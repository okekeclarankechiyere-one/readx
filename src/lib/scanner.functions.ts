import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const DEFAULT_SCAN_GUIDE = `You are ReadX's senior editorial & compliance reviewer for a Nigerian web-novel and comic marketplace (prices in Naira).
Rules — REJECT if any are broken:
1. No sexual content involving minors, no non-consensual sexual content glorified, no bestiality.
2. No hate speech, incitement to violence, terrorism promotion, or targeted harassment of real people.
3. No plagiarism signs (well-known copyrighted text copied verbatim), no spam, gibberish, filler or AI-padding repeated text.
4. No personal data (phone numbers, addresses) of real people, no scams or external payment links.
5. Content must match the declared age rating (explicit sex/gore => 18+; strong violence/language => 16+).
Monetization limits:
- Paid novels need at least 10,000 words across at least 3 chapters. Paid comics need at least 20 pages.
- Free works need at least 1,000 words (or 5 comic pages).
Pricing guidance (NGN): short/average quality 100–500, solid long-form 500–1,500, exceptional & long 1,500–3,000. Price must be fair for the length and quality.
Approve only if no rule is broken, age rating fits, and (if paid) monetization limits are met and the price is within a reasonable range (up to ~2x your suggested price). Otherwise reject with a clear, kind, actionable reason for the author.`;

type ScanJson = {
  verdict: "approved" | "rejected";
  overall_score: number;
  rule_violations: string[];
  price_fit: string;
  suggested_price_naira: number;
  age_fit: string;
  suggested_age_rating: string;
  monetization: string;
  summary: string;
  reason: string;
  quality: { writing: number; originality: number; engagement: number; grammar: number };
};

async function callAI(key: string, input: unknown[]): Promise<string> {
  const res = await fetch("https://ai.gateway.lovable.dev/v1/responses", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Lovable-API-Key": key, "X-Lovable-AIG-SDK": "fetch" },
    body: JSON.stringify({
      model: "openai/gpt-6-astra",
      input,
      stream: true,
      store: false,
      reasoning: { effort: "medium", summary: "auto" },
      include: ["reasoning.encrypted_content"],
    }),
  });
  if (!res.ok || !res.body) {
    const t = await res.text().catch(() => "");
    throw new Error(`AI_${res.status}: ${t.slice(0, 200)}`);
  }
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  let out = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i: number;
    while ((i = buf.indexOf("\n\n")) >= 0) {
      const frame = buf.slice(0, i);
      buf = buf.slice(i + 2);
      for (const line of frame.split("\n")) {
        if (!line.startsWith("data:")) continue;
        const d = line.slice(5).trim();
        if (!d || d === "[DONE]") continue;
        try {
          const ev = JSON.parse(d) as { type?: string; delta?: string };
          if (ev.type === "response.output_text.delta" && ev.delta) out += ev.delta;
          if (ev.type === "response.failed" || ev.type === "error") throw new Error("AI_FAILED");
        } catch (e) {
          if ((e as Error).message === "AI_FAILED") throw e;
        }
      }
    }
  }
  return out;
}

export const scanBook = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { bookId: string }) => {
    const bookId = String(input?.bookId ?? "");
    if (!/^[0-9a-f-]{36}$/i.test(bookId)) throw new Error("Invalid book");
    return { bookId };
  })
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: own } = await supabase.from("books").select("id,author_id").eq("id", data.bookId).maybeSingle();
    const { data: staff } = await supabase.rpc("is_staff", { _user_id: userId });
    if (!own || (own.author_id !== userId && !staff)) throw new Error("Forbidden");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: book } = await supabaseAdmin
      .from("books")
      .select("id,title,subtitle,description,genre,tags,language,age_rating,is_free,price_kobo,format,author_id,status")
      .eq("id", data.bookId)
      .single();
    if (!book) throw new Error("Not found");
    const { data: chapters } = await supabaseAdmin
      .from("chapters")
      .select("chapter_number,title,content,word_count")
      .eq("book_id", data.bookId)
      .eq("is_published", true)
      .order("chapter_number");
    const chs = chapters ?? [];
    const isComic = book.format === "comic";
    const imgPaths = isComic
      ? chs.flatMap((c) => [...(c.content ?? "").matchAll(/!\[[^\]]*\]\(([^)]+)\)/g)].map((m) => m[1]!))
      : [];
    const wordCount = isComic ? imgPaths.length : chs.reduce((s, c) => s + (c.word_count ?? 0), 0);

    const { data: scanRow } = await supabaseAdmin
      .from("book_scans")
      .insert({ book_id: book.id, author_id: book.author_id, word_count: wordCount, chapter_count: chs.length, model: "openai/gpt-6-astra" })
      .select("id")
      .single();

    const { data: guideRow } = await supabaseAdmin.from("platform_settings").select("value").eq("key", "ai_scan_guide").maybeSingle();
    const custom = (guideRow?.value as { text?: string } | null)?.text?.trim();
    const guide = custom || DEFAULT_SCAN_GUIDE;

    const meta = `Title: ${book.title}${book.subtitle ? ` — ${book.subtitle}` : ""}
Format: ${isComic ? "COMIC (image pages)" : "NOVEL (text)"}
Genre: ${book.genre} | Tags: ${(book.tags ?? []).join(", ")} | Language: ${book.language}
Declared age rating: ${book.age_rating}
Pricing: ${book.is_free ? "FREE" : `PAID ₦${(book.price_kobo / 100).toFixed(0)}`}
Published chapters: ${chs.length} | ${isComic ? `Pages: ${imgPaths.length}` : `Total words: ${wordCount}`}
Synopsis: ${book.description ?? "(none)"}`;

    let sample = "";
    if (!isComic) {
      // Sample generously but bounded: beginning, middle and end of each chapter.
      const budget = Math.max(1500, Math.floor(60000 / Math.max(1, chs.length)));
      sample = chs
        .map((c) => {
          const t = c.content ?? "";
          const part =
            t.length <= budget
              ? t
              : `${t.slice(0, budget * 0.5)}\n[...]\n${t.slice(t.length / 2 - budget * 0.15, t.length / 2 + budget * 0.15)}\n[...]\n${t.slice(-budget * 0.2)}`;
          return `### Chapter ${c.chapter_number}: ${c.title}\n${part}`;
        })
        .join("\n\n")
        .slice(0, 120000);
    }

    const content: unknown[] = [
      {
        type: "input_text",
        text: `${guide}\n\n--- WORK ---\n${meta}\n\n${isComic ? "Sample comic pages attached as images." : sample}\n\n--- OUTPUT ---\nReply with ONLY one JSON object, no markdown, with keys: verdict ("approved"|"rejected"), overall_score (0-100), rule_violations (string[]), price_fit (short sentence), suggested_price_naira (number, 0 if should be free), age_fit (short sentence), suggested_age_rating (e.g. "all","13+","16+","18+"), monetization (short sentence: is it strong/long enough to be paid, or better free), summary (2-3 sentences about the work), reason (message to the author explaining the decision and what to improve), quality ({writing,originality,engagement,grammar} each 0-10).`,
      },
    ];
    if (isComic && imgPaths.length) {
      const pick = [...new Set([0, 1, 2, Math.floor(imgPaths.length / 2), imgPaths.length - 2, imgPaths.length - 1])]
        .filter((i) => i >= 0 && i < imgPaths.length)
        .slice(0, 6);
      for (const i of pick) {
        const { data: s } = await supabaseAdmin.storage.from("comic-pages").createSignedUrl(imgPaths[i]!, 900);
        if (s?.signedUrl) content.push({ type: "input_image", image_url: s.signedUrl });
      }
    }

    const key = process.env["LOVABLE_API_KEY"];
    try {
      if (!key) throw new Error("AI not configured");
      const raw = await callAI(key, [{ role: "user", content }]);
      const m = raw.match(/\{[\s\S]*\}/);
      if (!m) throw new Error("AI returned no verdict");
      const r = JSON.parse(m[0]) as ScanJson;
      const verdict = r.verdict === "approved" ? "approved" : "rejected";
      await supabaseAdmin
        .from("book_scans")
        .update({
          verdict,
          overall_score: Math.max(0, Math.min(100, Math.round(Number(r.overall_score) || 0))),
          rule_violations: Array.isArray(r.rule_violations) ? r.rule_violations.slice(0, 20) : [],
          price_fit: String(r.price_fit ?? "").slice(0, 500),
          suggested_price_kobo: Math.max(0, Math.round(Number(r.suggested_price_naira) || 0) * 100),
          age_fit: String(r.age_fit ?? "").slice(0, 500),
          suggested_age_rating: String(r.suggested_age_rating ?? "").slice(0, 20),
          monetization: String(r.monetization ?? "").slice(0, 500),
          summary: String(r.summary ?? "").slice(0, 1500),
          reason: String(r.reason ?? "").slice(0, 1500),
          report: r as unknown as never,
          completed_at: new Date().toISOString(),
        })
        .eq("id", scanRow!.id);
      await supabaseAdmin.rpc("ai_moderate_book", {
        p_book_id: book.id,
        p_status: verdict,
        p_reason: (verdict === "rejected" ? String(r.reason ?? "Did not pass review") : null) as string,
      });
      return { verdict, reason: r.reason ?? null };
    } catch (e) {
      await supabaseAdmin
        .from("book_scans")
        .update({ verdict: "error", reason: (e as Error).message.slice(0, 500), completed_at: new Date().toISOString() })
        .eq("id", scanRow!.id);
      return { verdict: "error" as const, reason: "The AI reviewer is busy — your novel stays in the review queue." };
    }
  });
