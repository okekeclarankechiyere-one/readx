import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Bookmark, ChevronLeft, ChevronRight, List, Loader2, Lock, Type } from "lucide-react";
import { toast } from "sonner";
import { RequireAuth } from "@/components/RequireAuth";
import { supabase } from "@/integrations/supabase/client";
import { useSession } from "@/hooks/useAuth";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { readingTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { readerThemeStyles, useReadingPrefs } from "@/hooks/useReadingPrefs";
import { ComicPages } from "@/components/ComicPages";

export const Route = createFileRoute("/read/$bookId")({
  head: () => ({
    meta: [
      { title: "Reader — ReadX" },
      { name: "description", content: "Read your novel chapter by chapter with progress saving on ReadX." },
      { property: "og:title", content: "Reader — ReadX" },
      { property: "og:description", content: "Chapter-by-chapter reading with saved progress." },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => (
    <RequireAuth>
      <ReaderPage />
    </RequireAuth>
  ),
});

type Chapter = {
  id: string;
  chapter_number: number;
  title: string;
  content: string;
  word_count: number;
};

function ReaderPage() {
  const { bookId } = Route.useParams();
  const { user } = useSession();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [index, setIndex] = useState(0);
  const { prefs, setPrefs } = useReadingPrefs();
  const skin = readerThemeStyles[prefs.theme];

  useEffect(() => {
    const root = document.documentElement;
    const previousBackground = root.style.getPropertyValue("--safe-area-background");
    root.style.setProperty("--safe-area-background", skin.bg);
    return () => {
      if (previousBackground) {
        root.style.setProperty("--safe-area-background", previousBackground);
      } else {
        root.style.removeProperty("--safe-area-background");
      }
    };
  }, [skin.bg]);

  const book = useQuery({
    queryKey: ["book", bookId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("books")
        .select("id,title,author_id,is_free,price_kobo,status,format")
        .eq("id", bookId)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const chapters = useQuery({
    queryKey: ["reader-chapters", bookId, user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("chapters")
        .select("id,chapter_number,title,content,word_count")
        .eq("book_id", bookId)
        .eq("is_published", true)
        .order("chapter_number");
      if (error) throw error;
      return (data ?? []) as Chapter[];
    },
  });

  const progress = useQuery({
    queryKey: ["progress-one", bookId, user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("reading_progress")
        .select("chapter_number")
        .eq("book_id", bookId)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const list = chapters.data ?? [];
  const current = list[index];

  useEffect(() => {
    if (!progress.data || !list.length) return;
    const i = list.findIndex((c) => c.chapter_number === progress.data!.chapter_number);
    if (i > 0) setIndex(i);
  }, [progress.data, list.length]);

  const save = useMutation({
    mutationFn: async (c: Chapter) => {
      if (!user) return;
      const { error } = await supabase.from("reading_progress").upsert(
        {
          user_id: user.id,
          book_id: bookId,
          chapter_id: c.id,
          chapter_number: c.chapter_number,
          percent: Math.round(((index + 1) / Math.max(1, list.length)) * 100),
          last_read_at: new Date().toISOString(),
          completed: index + 1 >= list.length,
        },
        { onConflict: "user_id,book_id" },
      );
      if (error) throw error;
      await supabase.rpc("increment_reads", { p_book_id: bookId });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["progress"] }),
  });

  useEffect(() => {
    if (current) save.mutate(current);
    window.scrollTo({ top: 0 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.id]);

  const bookmark = useMutation({
    mutationFn: async () => {
      if (!user || !current) return;
      const { error } = await supabase
        .from("bookmarks")
        .insert({ user_id: user.id, book_id: bookId, chapter_id: current.id });
      if (error) throw error;
    },
    onSuccess: () => toast.success("Bookmark added"),
    onError: (e: Error) => toast.error(e.message),
  });

  const paragraphs = useMemo(() => (current?.content ?? "").split(/\n{2,}|\n/).filter(Boolean), [current?.content]);

  if (chapters.isLoading || book.isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  if (!list.length) {
    return (
      <div className="mx-auto flex min-h-screen max-w-lg flex-col items-center justify-center gap-4 px-6 text-center">
        <Lock className="h-8 w-8 text-primary" />
        <h1 className="font-display text-xl font-bold">No readable chapters</h1>
        <p className="text-sm text-muted-foreground">
          You may need to buy this novel, or the author hasn't published chapters yet.
        </p>
        <Button onClick={() => navigate({ to: "/book/$bookId", params: { bookId } })}>Back to novel</Button>
      </div>
    );
  }

  return (
    <div className="reader-page min-h-screen" style={{ background: skin.bg, color: skin.fg }}>
      <header
        className="sticky top-[env(safe-area-inset-top)] z-40 border-b border-border/40 backdrop-blur-xl"
        style={{ background: `${skin.bg}e6`, color: skin.fg }}
      >
        <div className="mx-auto flex max-w-2xl items-center gap-2 px-4 py-3">
          <Link
            to="/book/$bookId"
            params={{ bookId }}
            className="rounded-full p-2 text-muted-foreground hover:text-foreground"
            aria-label="Back to novel"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <div className="min-w-0 flex-1">
            <p className="line-clamp-1 text-xs text-muted-foreground">{book.data?.title}</p>
            <p className="line-clamp-1 text-sm font-semibold">
              Ch {current?.chapter_number}. {current?.title}
            </p>
          </div>
          <button
            onClick={() => bookmark.mutate()}
            className="rounded-full p-2 text-muted-foreground hover:text-primary"
            aria-label="Bookmark chapter"
          >
            <Bookmark className="h-5 w-5" />
          </button>
          <Sheet>
            <SheetTrigger asChild>
              <button
                className="rounded-full p-2 text-muted-foreground hover:text-foreground"
                aria-label="Display settings"
              >
                <Type className="h-5 w-5" />
              </button>
            </SheetTrigger>
            <SheetContent side="bottom" className="rounded-t-3xl">
              <SheetHeader>
                <SheetTitle>Reading settings</SheetTitle>
              </SheetHeader>
              <div className="mx-auto mt-4 max-w-md space-y-5 pb-8">
                <div>
                  <p className="mb-2 text-xs font-semibold text-muted-foreground">Theme</p>
                  <div className="grid grid-cols-3 gap-2">
                    {(["light", "sepia", "dark"] as const).map((t) => (
                      <button
                        key={t}
                        onClick={() => setPrefs({ theme: t })}
                        className={cn(
                          "rounded-xl border px-3 py-2 text-sm capitalize",
                          prefs.theme === t ? "border-primary text-primary" : "border-border",
                        )}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <p className="mb-2 text-xs font-semibold text-muted-foreground">Font</p>
                  <div className="grid grid-cols-2 gap-2">
                    {(["serif", "sans"] as const).map((f) => (
                      <button
                        key={f}
                        onClick={() => setPrefs({ font: f })}
                        className={cn(
                          "rounded-xl border px-3 py-2 text-sm capitalize",
                          prefs.font === f ? "border-primary text-primary" : "border-border",
                        )}
                        style={{ fontFamily: f === "serif" ? "Fraunces, Georgia, serif" : "Manrope, sans-serif" }}
                      >
                        {f}
                      </button>
                    ))}
                  </div>
                </div>
                <label className="block">
                  <span className="text-xs font-semibold text-muted-foreground">Text size · {prefs.fontSize}px</span>
                  <input
                    type="range"
                    min={14}
                    max={26}
                    value={prefs.fontSize}
                    onChange={(e) => setPrefs({ fontSize: Number(e.target.value) })}
                    className="mt-2 w-full accent-primary"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-semibold text-muted-foreground">
                    Line spacing · {prefs.lineHeight.toFixed(1)}
                  </span>
                  <input
                    type="range"
                    min={1.4}
                    max={2.4}
                    step={0.1}
                    value={prefs.lineHeight}
                    onChange={(e) => setPrefs({ lineHeight: Number(e.target.value) })}
                    className="mt-2 w-full accent-primary"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-semibold text-muted-foreground">Text width · {prefs.width}rem</span>
                  <input
                    type="range"
                    min={28}
                    max={52}
                    value={prefs.width}
                    onChange={(e) => setPrefs({ width: Number(e.target.value) })}
                    className="mt-2 w-full accent-primary"
                  />
                </label>
              </div>
            </SheetContent>
          </Sheet>
          <Sheet>
            <SheetTrigger asChild>
              <button className="rounded-full p-2 text-muted-foreground hover:text-foreground" aria-label="Chapters">
                <List className="h-5 w-5" />
              </button>
            </SheetTrigger>
            <SheetContent side="right" className="w-80">
              <SheetHeader>
                <SheetTitle>Chapters</SheetTitle>
              </SheetHeader>
              <div className="mt-4 space-y-1 overflow-y-auto pb-10">
                {list.map((c, i) => (
                  <button
                    key={c.id}
                    onClick={() => setIndex(i)}
                    className={cn(
                      "block w-full rounded-xl px-3 py-2 text-left text-sm",
                      i === index ? "bg-primary/15 text-primary" : "hover:bg-secondary",
                    )}
                  >
                    <span className="font-semibold">Ch {c.chapter_number}.</span> {c.title}
                    <span className="ml-1 text-[0.65rem] text-muted-foreground">{readingTime(c.word_count)}</span>
                  </button>
                ))}
              </div>
            </SheetContent>
          </Sheet>
        </div>
        <div className="h-0.5 bg-secondary">
          <div
            className="h-full bg-primary transition-all"
            style={{ width: `${((index + 1) / list.length) * 100}%` }}
          />
        </div>
      </header>

      <main className="mx-auto px-5 pb-32 pt-6" style={{ maxWidth: `${prefs.width}rem` }}>
        <h1 className="font-display mb-6 text-2xl font-bold leading-tight">{current?.title}</h1>
        <article
          className="space-y-5"
          style={{
            fontSize: prefs.fontSize,
            lineHeight: prefs.lineHeight,
            fontFamily: prefs.font === "serif" ? "Fraunces, Georgia, serif" : "Manrope, sans-serif",
          }}
        >
          {book.data?.format === "comic" ? (
            <ComicPages content={current?.content ?? ""} />
          ) : (
            paragraphs.map((p, i) => <p key={i}>{p}</p>)
          )}
        </article>
      </main>

      <div
        className="fixed inset-x-0 bottom-0 z-40 border-t border-border/40 backdrop-blur-xl"
        style={{ background: `${skin.bg}e6` }}
      >
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
          <Button variant="secondary" disabled={index === 0} onClick={() => setIndex((i) => i - 1)} className="gap-1">
            <ChevronLeft className="h-4 w-4" /> Prev
          </Button>
          <span className="text-xs text-muted-foreground">
            {index + 1} / {list.length}
          </span>
          <Button
            disabled={index + 1 >= list.length}
            onClick={() => setIndex((i) => i + 1)}
            className="gap-1"
          >
            Next <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
