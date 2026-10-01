import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { naira, timeAgo } from "@/lib/format";

type Scan = {
  id: string;
  book_id: string;
  verdict: string;
  overall_score: number | null;
  summary: string | null;
  reason: string | null;
  age_fit: string | null;
  price_fit: string | null;
  monetization: string | null;
  suggested_age_rating: string | null;
  suggested_price_kobo: number | null;
  word_count: number | null;
  chapter_count: number | null;
  rule_violations: unknown;
  created_at: string;
  books: { title: string } | null;
};

export function AiScanner({ isAdmin }: { isAdmin: boolean }) {
  const qc = useQueryClient();
  const [guide, setGuide] = useState("");
  const [open, setOpen] = useState<string | null>(null);

  const guideQ = useQuery({
    queryKey: ["ai-scan-guide"],
    queryFn: async () => {
      const { data, error } = await supabase.from("platform_settings").select("value").eq("key", "ai_scan_guide").maybeSingle();
      if (error) throw error;
      return ((data?.value as { text?: string } | null)?.text ?? "") as string;
    },
  });
  useEffect(() => {
    if (guideQ.data !== undefined) setGuide(guideQ.data);
  }, [guideQ.data]);

  const scans = useQuery({
    queryKey: ["book-scans"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("book_scans")
        .select("*,books(title)")
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      return (data ?? []) as unknown as Scan[];
    },
  });

  const saveGuide = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from("platform_settings")
        .upsert({ key: "ai_scan_guide", value: { text: guide.trim() } } as never, { onConflict: "key" });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(guide.trim() ? "Guide saved" : "Guide cleared — default guide in use");
      qc.invalidateQueries({ queryKey: ["ai-scan-guide"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  async function loadFile(f: File | undefined) {
    if (!f) return;
    if (f.size > 200_000) { toast.error("Guide file must be under 200KB"); return; }
    setGuide(await f.text());
  }

  return (
    <div className="space-y-4">
      <section className="space-y-2 rounded-2xl border border-border/60 p-3">
        <p className="font-semibold">Scanner guide</p>
        <p className="text-xs text-muted-foreground">
          The AI follows this guide when reviewing submissions. Leave empty to use the built-in default guide.
        </p>
        <Textarea rows={6} value={guide} onChange={(e) => setGuide(e.target.value)} disabled={!isAdmin} placeholder="Using default guide" />
        {isAdmin && (
          <div className="flex flex-wrap items-center gap-2">
            <label className="cursor-pointer rounded-full border border-border px-3 py-1.5 text-xs">
              Upload .txt / .md
              <input type="file" accept=".txt,.md,text/plain" className="hidden" onChange={(e) => loadFile(e.target.files?.[0])} />
            </label>
            <Button size="sm" onClick={() => saveGuide.mutate()} disabled={saveGuide.isPending}>
              {saveGuide.isPending ? "Saving…" : "Save guide"}
            </Button>
          </div>
        )}
      </section>

      <section className="space-y-2">
        <p className="font-semibold">Scan history</p>
        {scans.isLoading ? (
          <Skeleton className="h-32 w-full" />
        ) : !scans.data?.length ? (
          <p className="py-8 text-center text-sm text-muted-foreground">No scans yet.</p>
        ) : (
          scans.data.map((s) => (
            <div key={s.id} className="space-y-1 rounded-2xl border border-border/60 p-3 text-sm">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <Link to="/book/$bookId" params={{ bookId: s.book_id }} className="font-semibold hover:underline">
                    {s.books?.title ?? "Untitled"}
                  </Link>
                  <p className="text-xs text-muted-foreground">{timeAgo(s.created_at)}</p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {s.overall_score != null && <Badge variant="secondary">{s.overall_score}/100</Badge>}
                  <Badge variant={/approv/i.test(s.verdict) ? "default" : /reject/i.test(s.verdict) ? "destructive" : "secondary"}>
                    {s.verdict}
                  </Badge>
                </div>
              </div>
              {s.summary && <p className="text-xs text-muted-foreground">{s.summary}</p>}
              <button className="text-xs text-primary" onClick={() => setOpen(open === s.id ? null : s.id)}>
                {open === s.id ? "Hide details" : "Show details"}
              </button>
              {open === s.id && (
                <ul className="space-y-0.5 text-xs text-muted-foreground">
                  {s.reason && <li>Reason: {s.reason}</li>}
                  <li>Age fit: {s.age_fit ?? "—"} {s.suggested_age_rating ? `(suggested ${s.suggested_age_rating})` : ""}</li>
                  <li>Price fit: {s.price_fit ?? "—"} {s.suggested_price_kobo != null ? `(suggested ${naira(s.suggested_price_kobo)})` : ""}</li>
                  <li>Monetization: {s.monetization ?? "—"}</li>
                  <li>Words: {s.word_count ?? "—"} · Chapters: {s.chapter_count ?? "—"}</li>
                  {Array.isArray(s.rule_violations) && s.rule_violations.length > 0 && (
                    <li>Violations: {s.rule_violations.map((v) => (typeof v === "string" ? v : JSON.stringify(v))).join("; ")}</li>
                  )}
                </ul>
              )}
            </div>
          ))
        )}
      </section>
    </div>
  );
}
