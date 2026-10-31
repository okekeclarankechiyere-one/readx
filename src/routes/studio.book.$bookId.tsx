import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { ArrowLeft, Loader2, Plus, Send, Sparkles, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { RequireAuth } from "@/components/RequireAuth";
import { supabase } from "@/integrations/supabase/client";
import { useSession } from "@/hooks/useAuth";
import { fetchGenres } from "@/lib/queries";
import { uploadFile } from "@/lib/storage";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { naira, toKobo } from "@/lib/format";
import { comicPages, extractPdfText, renderPdfPages, splitIntoChapters, wordCount, type DraftChapter } from "@/lib/pdf-chapters";
import { titleChapters } from "@/lib/manuscript.functions";
import { scanBook } from "@/lib/scanner.functions";
import { useServerFn } from "@tanstack/react-start";

export const Route = createFileRoute("/studio/book/$bookId")({
  head: () => ({
    meta: [
      { title: "Edit novel — ReadX Studio" },
      { name: "description", content: "Edit your ReadX novel details, cover, pricing and chapters before publishing." },
      { property: "og:title", content: "Edit novel — ReadX Studio" },
      { property: "og:description", content: "Manage your novel's metadata and chapter list." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: () => (
    <RequireAuth>
      <EditBookPage />
    </RequireAuth>
  ),
});

function EditBookPage() {
  const { bookId } = Route.useParams();
  const { user } = useSession();
  const qc = useQueryClient();
  const navigate = useNavigate();

  const book = useQuery({
    queryKey: ["studio-book", bookId],
    queryFn: async () => {
      const { data, error } = await supabase.from("books").select("*").eq("id", bookId).single();
      if (error) throw error;
      return data;
    },
  });

  const genres = useQuery({ queryKey: ["genres"], queryFn: fetchGenres });

  const chapters = useQuery({
    queryKey: ["studio-chapters", bookId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("chapters")
        .select("id,title,chapter_number,word_count,is_published")
        .eq("book_id", bookId)
        .order("chapter_number");
      if (error) throw error;
      return data ?? [];
    },
  });

  const [form, setForm] = useState({
    title: "",
    subtitle: "",
    description: "",
    genre: "",
    tags: "",
    language: "English",
    age_rating: "13+",
    is_free: true,
    price: "0",
    license: "ALL_RIGHTS_RESERVED",
    format: "novel",
  });

  useEffect(() => {
    const b = book.data;
    if (!b) return;
    setForm({
      title: b.title,
      subtitle: b.subtitle ?? "",
      description: b.description ?? "",
      genre: b.genre,
      tags: (b.tags ?? []).join(", "),
      language: b.language,
      age_rating: b.age_rating,
      is_free: b.is_free,
      price: String((b.price_kobo ?? 0) / 100),
      license: b.license ?? "ALL_RIGHTS_RESERVED",
      format: b.format ?? "novel",
    });
  }, [book.data]);

  const save = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from("books")
        .update({
          title: form.title.trim(),
          subtitle: form.subtitle.trim() || null,
          description: form.description.trim(),
          genre: form.genre,
          tags: form.tags
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean),
          language: form.language,
          age_rating: form.age_rating,
          is_free: form.is_free,
          price_kobo: form.is_free ? 0 : toKobo(form.price),
          license: form.license,
          format: form.format,
        })
        .eq("id", bookId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Saved");
      qc.invalidateQueries({ queryKey: ["studio-book", bookId] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const uploadCover = useMutation({
    mutationFn: async (file: File) => {
      const path = await uploadFile("covers", user!.id, file);
      const { error } = await supabase.from("books").update({ cover_url: path }).eq("id", bookId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Cover updated");
      qc.invalidateQueries();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const runScan = useServerFn(scanBook);
  const submitForReview = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("submit_book", { p_book_id: bookId });
      if (error) throw error;
      toast.info("AI reviewer is scanning your work…");
      return runScan({ data: { bookId } });
    },
    onSuccess: (r) => {
      if (r.verdict === "approved") toast.success("Approved by the AI reviewer — your work is live!");
      else if (r.verdict === "rejected") toast.error(`Not approved: ${r.reason ?? "see notes"}`, { duration: 10000 });
      else toast.message(r.reason ?? "Submitted for review");
      qc.invalidateQueries();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const addChapter = useMutation({
    mutationFn: async () => {
      const next = (chapters.data?.length ?? 0) + 1;
      const { error } = await supabase.from("chapters").insert({
        book_id: bookId,
        chapter_number: next,
        title: `Chapter ${next}`,
        content: "",
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["studio-chapters", bookId] }),
    onError: (e: Error) => toast.error(e.message),
  });

  const [draft, setDraft] = useState<DraftChapter[]>([]);
  const [importing, setImporting] = useState<string | null>(null);

  const [pagesPer, setPagesPer] = useState("20");
  const analysePdf = async (file: File) => {
    if (form.format === "comic") return analyseComic(file);
    try {
      setDraft([]);
      setImporting("Reading PDF…");
      const text = await extractPdfText(file, (p) => setImporting(`Reading PDF… ${Math.round(p * 100)}%`));
      if (!text.trim()) throw new Error("No selectable text found in that PDF");
      setImporting("Organising chapters…");
      const parts = splitIntoChapters(text);
      setImporting("AI titling chapters…");
      let titles: Record<string, string> = {};
      try {
        const res = await titleChapters({
          data: { excerpts: parts.map((c, i) => ({ index: i + 1, text: c.content.slice(0, 900) })) },
        });
        titles = res.titles ?? {};
      } catch {
        titles = {};
      }
      setDraft(parts.map((c, i) => ({ ...c, title: c.title || titles[String(i + 1)] || `Chapter ${i + 1}` })));
      toast.success(`${parts.length} chapters detected`);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setImporting(null);
    }
  };

  const analyseComic = async (file: File) => {
    try {
      setDraft([]);
      setImporting("Rendering pages…");
      const pages = await renderPdfPages(file, (p) => setImporting(`Rendering pages… ${Math.round(p * 100)}%`));
      if (!pages.length) throw new Error("No pages found in that PDF");
      const paths: string[] = [];
      for (let i = 0; i < pages.length; i++) {
        setImporting(`Uploading page ${i + 1} of ${pages.length}…`);
        const path = `${user!.id}/${bookId}/${crypto.randomUUID()}.jpg`;
        const { error } = await supabase.storage.from("comic-pages").upload(path, pages[i]!, { contentType: "image/jpeg" });
        if (error) throw error;
        paths.push(path);
      }
      const per = Math.max(1, Number(pagesPer) || 20);
      const parts: DraftChapter[] = [];
      for (let i = 0; i < paths.length; i += per) {
        const chunk = paths.slice(i, i + per);
        parts.push({
          title: `Episode ${parts.length + 1}`,
          content: chunk.map((p, j) => `![Page ${i + j + 1}](${p})`).join("\n"),
        });
      }
      setDraft(parts);
      toast.success(`${paths.length} pages organised into ${parts.length} episodes`);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setImporting(null);
    }
  };

  const importChapters = useMutation({
    mutationFn: async () => {
      const start = (chapters.data?.length ?? 0) + 1;
      const rows = draft.map((c, i) => ({
        book_id: bookId,
        chapter_number: start + i,
        title: c.title.slice(0, 120),
        content: c.content,
        word_count: form.format === "comic" ? comicPages(c.content).length : wordCount(c.content),
        ...(form.format === "comic" ? { is_published: true } : {}),
      }));
      const { error } = await supabase.from("chapters").insert(rows);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Chapters added to draft");
      setDraft([]);
      qc.invalidateQueries({ queryKey: ["studio-chapters", bookId] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const deleteBook = useMutation({
    mutationFn: async () => {
      // Soft delete: buyers keep the book in their library; it leaves Explore.
      const { error } = await supabase.rpc("author_delete_book", { p_book_id: bookId });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Novel deleted");
      navigate({ to: "/studio" });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const b = book.data;

  return (
    <div className="min-h-screen bg-background pb-16">
      <header className="sticky top-0 z-40 border-b border-border/60 bg-background/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-lg items-center gap-3 px-4 py-3">
          <Link to="/studio" className="rounded-full p-1.5 text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <h1 className="font-display truncate text-lg font-bold">{b?.title ?? "Novel"}</h1>
          {b && <Badge className="ml-auto shrink-0">{b.status.replaceAll("_", " ")}</Badge>}
        </div>
      </header>

      <main className="mx-auto max-w-lg px-4 py-4">
        {b?.status === "rejected" && b.rejection_reason && (
          <p className="mb-4 rounded-2xl border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
            Rejected: {b.rejection_reason}
          </p>
        )}

        <Tabs defaultValue="details">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="details">Details</TabsTrigger>
            <TabsTrigger value="chapters">Chapters</TabsTrigger>
          </TabsList>

          <TabsContent value="details" className="mt-4 space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="b-title">Title</Label>
              <Input id="b-title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="b-sub">Subtitle</Label>
              <Input
                id="b-sub"
                value={form.subtitle}
                onChange={(e) => setForm({ ...form, subtitle: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="b-desc">Synopsis</Label>
              <Textarea
                id="b-desc"
                rows={5}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="b-genre">Genre</Label>
              <select
                id="b-genre"
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                value={form.genre}
                onChange={(e) => setForm({ ...form, genre: e.target.value })}
              >
                {(genres.data ?? []).map((g) => (
                  <option key={g.slug ?? g.name} value={g.name}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="b-tags">Tags (comma separated)</Label>
              <Input id="b-tags" value={form.tags} onChange={(e) => setForm({ ...form, tags: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="b-lang">Language</Label>
                <Input
                  id="b-lang"
                  value={form.language}
                  onChange={(e) => setForm({ ...form, language: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="b-age">Age rating</Label>
                <Input
                  id="b-age"
                  value={form.age_rating}
                  onChange={(e) => setForm({ ...form, age_rating: e.target.value })}
                />
              </div>
            </div>
            <div className="glass flex items-center justify-between rounded-2xl p-3">
              <div>
                <p className="text-sm font-semibold">Free to read</p>
                <p className="text-[0.7rem] text-muted-foreground">Turn off to charge readers per novel</p>
              </div>
              <Switch checked={form.is_free} onCheckedChange={(v) => setForm({ ...form, is_free: v })} />
            </div>
            {!form.is_free && (
              <div className="space-y-1.5">
                <Label htmlFor="b-price">Price (₦)</Label>
                <Input
                  id="b-price"
                  inputMode="decimal"
                  value={form.price}
                  onChange={(e) => setForm({ ...form, price: e.target.value })}
                />
                <p className="text-[0.7rem] text-muted-foreground">Readers pay {naira(toKobo(form.price))}</p>
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="b-format">Type</Label>
              <select
                id="b-format"
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                value={form.format}
                onChange={(e) => setForm({ ...form, format: e.target.value })}
              >
                <option value="novel">Novel (text)</option>
                <option value="comic">Comic (image pages)</option>
              </select>
              <p className="text-[0.7rem] text-muted-foreground">Comics must be added with the Automatic (PDF) upload.</p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="b-license">Rights</Label>
              <select
                id="b-license"
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                value={form.license}
                onChange={(e) => setForm({ ...form, license: e.target.value })}
              >
                <option value="ALL_RIGHTS_RESERVED">All rights reserved</option>
                <option value="COPYRIGHT_ALLOWED">Copyright allowed (readers may share/reuse)</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="b-cover">Cover image</Label>
              <Input
                id="b-cover"
                type="file"
                accept="image/*"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) uploadCover.mutate(f);
                }}
              />
            </div>

            <Button className="w-full" onClick={() => save.mutate()} disabled={save.isPending}>
              {save.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save changes
            </Button>
            {(b?.status === "draft" || b?.status === "rejected" || b?.status === "unpublished") && (
              <Button
                variant="secondary"
                className="w-full"
                onClick={() => submitForReview.mutate()}
                disabled={submitForReview.isPending}
              >
                <Send className="mr-2 h-4 w-4" /> Submit for review
              </Button>
            )}
            <Button
              variant="ghost"
              className="w-full text-destructive"
              onClick={() => {
                if (confirm("Delete this novel and all its chapters?")) deleteBook.mutate();
              }}
            >
              <Trash2 className="mr-2 h-4 w-4" /> Delete novel
            </Button>
          </TabsContent>

          <TabsContent value="chapters" className="mt-4">
            <Tabs defaultValue="manual">
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="manual">Manual</TabsTrigger>
                <TabsTrigger value="auto">Automatic (PDF)</TabsTrigger>
              </TabsList>

              <TabsContent value="manual" className="mt-3">
                <Button className="w-full" onClick={() => addChapter.mutate()} disabled={addChapter.isPending}>
                  <Plus className="mr-2 h-4 w-4" /> Add chapter
                </Button>
              </TabsContent>

              <TabsContent value="auto" className="mt-3 space-y-3">
                <div className="glass rounded-2xl p-3">
                  <p className="flex items-center gap-1.5 text-sm font-semibold">
                    <Sparkles className="h-4 w-4 text-primary" /> AI manuscript import
                  </p>
                  <p className="mt-1 text-[0.7rem] text-muted-foreground">
                    {form.format === "comic"
                      ? "Comic mode: upload your comic PDF. Every page is kept as an image, in order, and grouped into episodes."
                      : "Upload your manuscript as a PDF. We extract the text, split it into chapters and let AI name them — then add them all to this draft."}
                  </p>
                  {form.format === "comic" && (
                    <label className="mt-2 flex items-center gap-2 text-[0.7rem]">
                      Pages per episode
                      <Input className="h-8 w-20" inputMode="numeric" value={pagesPer} onChange={(e) => setPagesPer(e.target.value)} />
                    </label>
                  )}
                  {b?.format !== form.format && (
                    <p className="mt-2 text-[0.7rem] text-destructive">Save details first so the type change is kept.</p>
                  )}
                  <Input
                    className="mt-3"
                    type="file"
                    accept="application/pdf"
                    disabled={!!importing}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void analysePdf(f);
                    }}
                  />
                  {importing && (
                    <p className="mt-2 flex items-center gap-2 text-[0.7rem] text-muted-foreground">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" /> {importing}
                    </p>
                  )}
                </div>

                {draft.length > 0 && (
                  <>
                    <div className="space-y-2">
                      {draft.map((c, i) => (
                        <div key={i} className="glass rounded-2xl p-3">
                          <Input
                            value={c.title}
                            onChange={(e) => {
                              const next = [...draft];
                              next[i] = { ...c, title: e.target.value };
                              setDraft(next);
                            }}
                          />
                          {form.format === "comic" ? (
                            <p className="mt-1 text-[0.65rem] text-muted-foreground">{comicPages(c.content).length} pages</p>
                          ) : (
                            <>
                              <p className="mt-1.5 line-clamp-2 text-[0.7rem] text-muted-foreground">{c.content}</p>
                              <p className="mt-1 text-[0.65rem] text-muted-foreground">{wordCount(c.content)} words</p>
                            </>
                          )}
                        </div>
                      ))}
                    </div>
                    <Button
                      className="w-full"
                      onClick={() => importChapters.mutate()}
                      disabled={importChapters.isPending}
                    >
                      {importChapters.isPending ? (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      ) : (
                        <Upload className="mr-2 h-4 w-4" />
                      )}
                      Add {draft.length} chapters to draft
                    </Button>
                    <Button variant="ghost" className="w-full" onClick={() => setDraft([])}>
                      Discard
                    </Button>
                  </>
                )}
              </TabsContent>
            </Tabs>

            <div className="mt-4 space-y-2">
              {!chapters.data?.length ? (
                <p className="glass rounded-2xl p-6 text-center text-sm text-muted-foreground">
                  No chapters yet. Add your first one.
                </p>
              ) : (
                chapters.data.map((c) => (
                  <Link
                    key={c.id}
                    to="/studio/chapter/$chapterId"
                    params={{ chapterId: c.id }}
                    className="glass flex items-center justify-between gap-3 rounded-2xl p-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">
                        {c.chapter_number}. {c.title}
                      </p>
                      <p className="text-[0.7rem] text-muted-foreground">{c.word_count} words</p>
                    </div>
                    <Badge variant={c.is_published ? "default" : "outline"}>
                      {c.is_published ? "Published" : "Draft"}
                    </Badge>
                  </Link>
                ))
              )}
            </div>
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}
