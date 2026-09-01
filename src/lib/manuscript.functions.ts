import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

type Input = { excerpts: { index: number; text: string }[] };

/** AI-enhance imported chapters: generate a short title for each chapter excerpt. */
export const titleChapters = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: Input) => {
    if (!input || !Array.isArray(input.excerpts)) throw new Error("Invalid input");
    return {
      excerpts: input.excerpts.slice(0, 60).map((e) => ({
        index: Number(e.index),
        text: String(e.text ?? "").slice(0, 900),
      })),
    };
  })
  .handler(async ({ data }) => {
    const key = process.env["LOVABLE_API_KEY"];
    if (!key || data.excerpts.length === 0) return { titles: {} as Record<string, string> };

    const prompt = [
      "You are helping an author import a manuscript. For each numbered excerpt below, write a short, evocative chapter title (max 6 words, no quotes, no 'Chapter' prefix).",
      'Reply with ONLY a JSON object mapping the excerpt number to the title, e.g. {"1":"The Long Road Home"}.',
      "",
      ...data.excerpts.map((e) => `#${e.index}\n${e.text}\n`),
    ].join("\n");

    try {
      const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "openai/gpt-5.6-sol",
          messages: [{ role: "user", content: prompt }],
        }),
      });
      if (!res.ok) return { titles: {} as Record<string, string> };
      const json = (await res.json()) as { choices?: { message?: { content?: string } }[] };
      const raw = json.choices?.[0]?.message?.content ?? "";
      const match = raw.match(/\{[\s\S]*\}/);
      if (!match) return { titles: {} as Record<string, string> };
      const parsed = JSON.parse(match[0]) as Record<string, unknown>;
      const titles: Record<string, string> = {};
      for (const [k, v] of Object.entries(parsed)) {
        if (typeof v === "string" && v.trim()) titles[k] = v.trim().slice(0, 120);
      }
      return { titles };
    } catch {
      return { titles: {} as Record<string, string> };
    }
  });
