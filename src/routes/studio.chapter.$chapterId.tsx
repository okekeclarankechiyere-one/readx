import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Loader2, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { RequireAuth } from "@/components/RequireAuth";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { readingTime } from "@/lib/format";

export const Route = createFileRoute("/studio/chapter/$chapterId")({
  head: () => ({
    meta: [
      { title: "Chapter Editor — ReadX Studio" },
      { name: "description", content: "Write and publish chapters of your ReadX novel with live word count." },
      { property: "og:title", content: "Chapter Editor — ReadX Studio" },
      { property: "og:description", content: "Draft, edit and publish your novel chapters." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => (
    <RequireAuth>
      <ChapterEditor />
    </RequireAuth>
  ),
});

function countWords(text: string) {
  const t = text.trim();
  return t ? t.split(/\s+/).length : 0;
}

function ChapterEditor() {
  const { chapterId } = Route.useParams();
  const qc = useQueryClient();
  const navigate = useNavigate();

  const chapter = useQuery({
    queryKey: ["studio-chapter", chapterId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("chapters")
        .select("id,book_id,title,content,chapter_number,is_published,books(title,status)")
        .eq("id", chapterId)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [number, setNumber] = useState(1);
  const [published, setPublished] = useState(false);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    const c = chapter.data;
    if (!c) return;
    setTitle(c.title);
    setContent(c.content ?? "");
    setNumber(c.chapter_number);
    setPublished(c.is_published);
    setDirty(false);
  }, [chapter.data]);

  const words = useMemo(() => countWords(content), [content]);

  const save = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from("chapters")
        .update({
          title: title.trim() || `Chapter ${number}`,
          content,
          chapter_number: number,
          is_published: published,
          word_count: words,
        })
        .eq("id", chapterId);
      if (error) throw error;
    },
    onSuccess: () => {
      setDirty(false);
      toast.success("Chapter saved");
      qc.invalidateQueries({ queryKey: ["studio-chapter", chapterId] });
      qc.invalidateQueries({ queryKey: ["studio-chapters"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("chapters").delete().eq("id", chapterId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Chapter deleted");
      const bookId = chapter.data?.book_id;
      if (bookId) navigate({ to: "/studio/book/$bookId", params: { bookId } });
      else navigate({ to: "/studio" });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const bookId = chapter.data?.book_id;

  return (
    <div className="min-h-screen bg-background pb-24">
      <header className="sticky top-0 z-40 border-b border-border/60 bg-background/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-lg items-center gap-3 px-4 py-3">
          {bookId ? (
            <Link
              to="/studio/book/$bookId"
              params={{ bookId }}
              className="rounded-full p-1.5 text-muted-foreground hover:text-foreground"
              aria-label="Back to novel"
            >
              <ArrowLeft className="h-5 w-5" />
            </Link>
          ) : (
            <Link to="/studio" className="rounded-full p-1.5 text-muted-foreground hover:text-foreground">
              <ArrowLeft className="h-5 w-5" />
            </Link>
          )}
          <h1 className="font-display truncate text-lg font-bold">
            {chapter.data?.books?.title ?? "Chapter editor"}
          </h1>
          <Button
            size="sm"
            className="ml-auto shrink-0"
            onClick={() => save.mutate()}
            disabled={save.isPending || !dirty}
          >
            {save.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            <span className="ml-1">Save</span>
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-lg space-y-4 px-4 py-4">
        {chapter.isLoading ? (
          <>
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-[50vh] w-full" />
          </>
        ) : !chapter.data ? (
          <p className="py-16 text-center text-sm text-muted-foreground">Chapter not found.</p>
        ) : (
          <>
            <div className="flex gap-3">
              <div className="w-24 space-y-1.5">
                <Label htmlFor="num">No.</Label>
                <Input
                  id="num"
                  type="number"
                  min={1}
                  value={number}
                  onChange={(e) => {
                    setNumber(Number(e.target.value) || 1);
                    setDirty(true);
                  }}
                />
              </div>
              <div className="flex-1 space-y-1.5">
                <Label htmlFor="title">Chapter title</Label>
                <Input
                  id="title"
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    setDirty(true);
                  }}
                  placeholder="The night everything changed"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-end justify-between">
                <Label htmlFor="content">Content</Label>
                <span className="text-xs text-muted-foreground">
                  {words.toLocaleString()} words · {readingTime(words)}
                </span>
              </div>
              <Textarea
                id="content"
                value={content}
                onChange={(e) => {
                  setContent(e.target.value);
                  setDirty(true);
                }}
                placeholder="Start writing…"
                className="min-h-[55vh] leading-relaxed"
              />
            </div>

            <div className="flex items-center justify-between rounded-2xl border border-border/60 p-3">
              <div>
                <p className="text-sm font-semibold">Published chapter</p>
                <p className="text-xs text-muted-foreground">Unpublished chapters stay hidden from readers.</p>
              </div>
              <Switch
                checked={published}
                onCheckedChange={(v) => {
                  setPublished(v);
                  setDirty(true);
                }}
              />
            </div>

            <Button
              variant="ghost"
              className="w-full text-destructive hover:text-destructive"
              onClick={() => {
                if (confirm("Delete this chapter permanently?")) remove.mutate();
              }}
              disabled={remove.isPending}
            >
              <Trash2 className="mr-2 h-4 w-4" /> Delete chapter
            </Button>
          </>
        )}
      </main>
    </div>
  );
}
