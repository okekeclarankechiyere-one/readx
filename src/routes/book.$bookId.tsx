import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpen, Bookmark, Check, Download, Flag, Lock, Star, UserPlus, Users } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { AppShell } from "@/components/layout/AppShell";
import { CoverImage } from "@/components/CoverImage";
import { supabase } from "@/integrations/supabase/client";
import { useSession, useWallet } from "@/hooks/useAuth";
import { compact, naira, rating, timeAgo } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

export const Route = createFileRoute("/book/$bookId")({
  head: () => ({
    meta: [
      { title: "Novel details — ReadX" },
      {
        name: "description",
        content: "Read the synopsis, chapter list, reviews and price of this novel before you start reading on ReadX.",
      },
      { property: "og:title", content: "Novel details — ReadX" },
      { property: "og:description", content: "Synopsis, chapters, reviews and pricing." },
      { property: "og:type", content: "book" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: BookDetail,
});

function BookDetail() {
  const { bookId } = Route.useParams();
  const { user } = useSession();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { data: wallet } = useWallet();
  const [reviewBody, setReviewBody] = useState("");
  const [stars, setStars] = useState(5);
  const [reportReason, setReportReason] = useState("");
  const [payOpen, setPayOpen] = useState(false);
  const [pdfProgress, setPdfProgress] = useState<number | null>(null);


  const book = useQuery({
    queryKey: ["book", bookId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("books")
        .select("*,profiles!books_author_id_fkey(id,username,full_name,bio)")
        .eq("id", bookId)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const chapters = useQuery({
    queryKey: ["chapters", bookId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("chapters")
        .select("id,chapter_number,title,word_count,is_published")
        .eq("book_id", bookId)
        .eq("is_published", true)
        .order("chapter_number");
      if (error) throw error;
      return data ?? [];
    },
  });

  const access = useQuery({
    queryKey: ["access", bookId, user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("can_access_book", {
        _book_id: bookId,
        _user_id: user!.id,
      });
      if (error) throw error;
      return !!data;
    },
  });

  const saved = useQuery({
    queryKey: ["saved", bookId, user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("library")
        .select("book_id")
        .eq("book_id", bookId)
        .maybeSingle();
      if (error) throw error;
      return !!data;
    },
  });

  const following = useQuery({
    queryKey: ["following", book.data?.author_id, user?.id],
    enabled: !!user && !!book.data?.author_id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("follows")
        .select("author_id")
        .eq("author_id", book.data!.author_id)
        .maybeSingle();
      if (error) throw error;
      return !!data;
    },
  });

  const reviews = useQuery({
    queryKey: ["reviews", bookId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("reviews")
        .select("id,rating,body,created_at,user_id,profiles(username,full_name)")
        .eq("book_id", bookId)
        .eq("hidden", false)
        .order("created_at", { ascending: false })
        .limit(30);
      if (error) throw error;
      return data ?? [];
    },
  });

  const purchase = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc("purchase_book", { p_book_id: bookId });
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      setPayOpen(false);
      toast.success("Payment successful — happy reading!");
      qc.invalidateQueries();
      navigate({ to: "/read/$bookId", params: { bookId } });
    },
    onError: (e: Error) => {
      setPayOpen(false);
      const m = e.message.includes("INSUFFICIENT")
        ? "Payment failed — insufficient wallet balance."
        : `Payment failed — ${e.message.replace(/_/g, " ").toLowerCase()}`;
      toast.error(m);
    },
  });


  const toggleSave = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("NOT_AUTHENTICATED");
      if (saved.data) {
        const { error } = await supabase.from("library").delete().eq("book_id", bookId).eq("user_id", user.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("library").insert({ book_id: bookId, user_id: user.id });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["saved", bookId, user?.id] });
      qc.invalidateQueries({ queryKey: ["library"] });
    },
    onError: () => navigate({ to: "/auth" }),
  });

  const toggleFollow = useMutation({
    mutationFn: async () => {
      if (!user || !book.data) throw new Error("NOT_AUTHENTICATED");
      if (following.data) {
        const { error } = await supabase
          .from("follows")
          .delete()
          .eq("author_id", book.data.author_id)
          .eq("follower_id", user.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("follows")
          .insert({ author_id: book.data.author_id, follower_id: user.id });
        if (error) throw error;
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["following"] }),
    onError: () => navigate({ to: "/auth" }),
  });

  const submitReview = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("NOT_AUTHENTICATED");
      const { error } = await supabase
        .from("reviews")
        .upsert({ book_id: bookId, user_id: user.id, rating: stars, body: reviewBody }, { onConflict: "book_id,user_id" });
      if (error) throw error;
    },
    onSuccess: () => {
      setReviewBody("");
      toast.success("Review posted");
      qc.invalidateQueries({ queryKey: ["reviews", bookId] });
      qc.invalidateQueries({ queryKey: ["book", bookId] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const report = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("NOT_AUTHENTICATED");
      const { error } = await supabase.from("reports").insert({
        reporter_id: user.id,
        book_id: bookId,
        reason: "content",
        description: reportReason,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setReportReason("");
      toast.success("Report sent to moderators");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (book.isLoading) {
    return (
      <AppShell title="Loading">
        <Skeleton className="h-60 w-full rounded-3xl" />
      </AppShell>
    );
  }

  const b = book.data;
  if (!b) {
    return (
      <AppShell title="Not found">
        <p className="text-sm text-muted-foreground">This novel is unavailable.</p>
      </AppShell>
    );
  }

  const author = b.profiles as unknown as { id: string; username: string; full_name: string; bio: string | null } | null;
  const owned = !!access.data;
  const canRead = b.is_free || owned || user?.id === b.author_id;

  return (
    <AppShell title={b.title}>
      <section className="glass relative overflow-hidden rounded-3xl p-4">
        <div className="pointer-events-none absolute -left-10 -top-12 h-32 w-32 rounded-full bg-primary/20 blur-3xl" />
        <div className="relative flex gap-4">
          <CoverImage path={b.cover_url} title={b.title} className="aspect-[2/3] w-28 shrink-0" />
          <div className="min-w-0">
            <h1 className="font-display text-xl font-black leading-tight">{b.title}</h1>
            {b.subtitle && <p className="mt-0.5 text-xs text-muted-foreground">{b.subtitle}</p>}
            <p className="mt-1 text-xs text-muted-foreground">
              by {author?.full_name || author?.username || "Unknown"}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-[0.7rem] text-muted-foreground">
              <span className="flex items-center gap-1">
                <Star className="h-3 w-3 fill-primary text-primary" />
                {rating(b.rating_sum, b.rating_count)} ({b.rating_count})
              </span>
              <span>· {compact(b.reads_count)} reads</span>
              <span>· {chapters.data?.length ?? 0} chapters</span>
            </div>
            <p className="mt-2 text-sm font-bold">
              <span className={b.is_free ? "text-success" : "text-primary"}>
                {b.is_free ? "Free to read" : naira(b.price_kobo)}
              </span>
            </p>
          </div>
        </div>

        <div className="relative mt-4 flex gap-2">
          {canRead ? (
            <Link
              to="/read/$bookId"
              params={{ bookId }}
              className="flex flex-1 items-center justify-center gap-2 rounded-full bg-primary px-4 py-2.5 text-sm font-bold text-primary-foreground"
            >
              <BookOpen className="h-4 w-4" /> {owned && !b.is_free ? "Continue" : "Start reading"}
            </Link>
          ) : (
            <Dialog open={payOpen} onOpenChange={setPayOpen}>
              <Button
                className="flex-1 rounded-full font-bold"
                disabled={purchase.isPending}
                onClick={() => (user ? setPayOpen(true) : navigate({ to: "/auth" }))}
              >
                <Lock className="mr-1 h-4 w-4" />
                {purchase.isPending ? "Processing…" : `Pay ${naira(b.price_kobo)}`}
              </Button>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Confirm payment</DialogTitle>
                  <DialogDescription>
                    Pay {naira(b.price_kobo)} from your wallet to unlock “{b.title}”.
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-1 rounded-2xl bg-secondary/60 p-3 text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Price</span>
                    <span className="font-semibold">{naira(b.price_kobo)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Wallet balance</span>
                    <span className="font-semibold">{naira(wallet?.balance_kobo)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Balance after</span>
                    <span className="font-semibold">
                      {naira((wallet?.balance_kobo ?? 0) - b.price_kobo)}
                    </span>
                  </div>
                </div>
                {(wallet?.balance_kobo ?? 0) < b.price_kobo && (
                  <p className="text-xs font-semibold text-destructive">
                    Insufficient balance —{" "}
                    <Link to="/wallet/deposit" className="underline">
                      fund your wallet
                    </Link>{" "}
                    to continue.
                  </p>
                )}
                <DialogFooter>
                  <Button variant="secondary" onClick={() => setPayOpen(false)}>
                    Cancel
                  </Button>
                  <Button
                    disabled={purchase.isPending || (wallet?.balance_kobo ?? 0) < b.price_kobo}
                    onClick={() => purchase.mutate()}
                  >
                    {purchase.isPending ? "Processing…" : "Confirm & pay"}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          )}

          <Button
            variant="secondary"
            size="icon"
            className="rounded-full"
            aria-label="Save to library"
            onClick={() => toggleSave.mutate()}
          >
            {saved.data ? <Check className="h-4 w-4 text-success" /> : <Bookmark className="h-4 w-4" />}
          </Button>
        </div>
        {!canRead && user && (
          <p className="relative mt-2 text-[0.7rem] text-muted-foreground">
            Wallet balance {naira(wallet?.balance_kobo)} ·{" "}
            <Link to="/wallet/deposit" className="text-primary underline">
              Fund wallet
            </Link>
          </p>
        )}
        {canRead && user && (
          <Button
            variant="outline"
            className="relative mt-3 w-full rounded-full"
            disabled={pdfProgress !== null}
            onClick={async () => {
              try {
                setPdfProgress(0);
                const { data, error } = await supabase
                  .from("chapters")
                  .select("chapter_number,title,content")
                  .eq("book_id", bookId)
                  .eq("is_published", true)
                  .order("chapter_number");
                if (error) throw error;
                const { downloadBookPdf } = await import("@/lib/pdf-export");
                await downloadBookPdf({
                  title: b.title,
                  author: author?.full_name || author?.username || "Unknown",
                  format: (b as { format?: string }).format ?? "novel",
                  chapters: data ?? [],
                  onProgress: (p) => setPdfProgress(p),
                });
              } catch (e) {
                toast.error(e instanceof Error ? e.message : "Download failed");
              } finally {
                setPdfProgress(null);
              }
            }}
          >
            <Download className="mr-1 h-4 w-4" />
            {pdfProgress !== null ? `Preparing PDF… ${Math.round(pdfProgress * 100)}%` : "Download PDF"}
          </Button>
        )}
      </section>

      <section className="mt-6">
        <h2 className="font-display text-base font-bold">Synopsis</h2>
        <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-muted-foreground">{b.description}</p>
        <div className="mt-3 flex flex-wrap gap-1.5">
          <span className="rounded-full border border-border/70 px-2.5 py-1 text-[0.65rem] capitalize text-muted-foreground">
            {b.genre}
          </span>
          {(b.tags ?? []).map((t) => (
            <span key={t} className="rounded-full border border-border/70 px-2.5 py-1 text-[0.65rem] text-muted-foreground">
              #{t}
            </span>
          ))}
          <span className="rounded-full border border-border/70 px-2.5 py-1 text-[0.65rem] text-muted-foreground">
            {b.age_rating}
          </span>
          <span className="rounded-full border border-border/70 px-2.5 py-1 text-[0.65rem] text-muted-foreground">
            {b.license === "COPYRIGHT_ALLOWED" ? "Copyright allowed" : "All rights reserved"}
          </span>
        </div>
      </section>

      <section className="glass mt-6 rounded-2xl p-4">
        <div className="flex items-center justify-between gap-3">
          <Link
            to="/author/$authorId"
            params={{ authorId: b.author_id }}
            className="min-w-0"
          >
            <p className="text-sm font-bold">{author?.full_name || author?.username}</p>
            <p className="line-clamp-2 text-[0.7rem] text-muted-foreground">{author?.bio || "ReadX author"}</p>
          </Link>
          <Button size="sm" variant={following.data ? "secondary" : "default"} className="rounded-full" onClick={() => toggleFollow.mutate()}>
            {following.data ? <Users className="mr-1 h-3.5 w-3.5" /> : <UserPlus className="mr-1 h-3.5 w-3.5" />}
            {following.data ? "Following" : "Follow"}
          </Button>
        </div>
      </section>

      <section className="mt-6">
        <h2 className="font-display text-base font-bold">Chapters</h2>
        <div className="mt-2 space-y-1.5">
          {(chapters.data ?? []).map((c, i) => {
            const locked = !canRead && i > 0;
            return locked ? (
              <div key={c.id} className="flex items-center justify-between rounded-xl border border-border/60 px-3 py-2.5 opacity-60">
                <span className="line-clamp-1 text-sm">
                  {c.chapter_number}. {c.title}
                </span>
                <Lock className="h-3.5 w-3.5 text-muted-foreground" />
              </div>
            ) : (
              <Link
                key={c.id}
                to="/read/$bookId"
                params={{ bookId }}
                search={{ ch: c.chapter_number }}
                className="flex items-center justify-between rounded-xl border border-border/60 px-3 py-2.5 transition-colors hover:border-primary/50"
              >
                <span className="line-clamp-1 text-sm">
                  {c.chapter_number}. {c.title}
                </span>
                <span className="shrink-0 text-[0.65rem] text-muted-foreground">{c.word_count} words</span>
              </Link>
            );
          })}
          {!chapters.data?.length && <p className="text-xs text-muted-foreground">No chapters published yet.</p>}
        </div>
      </section>

      <section className="mt-6">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-bold">Reviews</h2>
          <Dialog>
            <DialogTrigger asChild>
              <Button variant="ghost" size="sm" className="text-muted-foreground">
                <Flag className="mr-1 h-3.5 w-3.5" /> Report
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Report this novel</DialogTitle>
                <DialogDescription>Tell moderators what's wrong. We review every report.</DialogDescription>
              </DialogHeader>
              <Textarea value={reportReason} onChange={(e) => setReportReason(e.target.value)} placeholder="Describe the issue" />
              <DialogFooter>
                <Button onClick={() => report.mutate()} disabled={!reportReason || report.isPending}>
                  Send report
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>

        {user && (
          <div className="glass mt-2 rounded-2xl p-3">
            <div className="flex gap-1">
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} onClick={() => setStars(n)} aria-label={`${n} stars`}>
                  <Star className={n <= stars ? "h-5 w-5 fill-primary text-primary" : "h-5 w-5 text-muted-foreground"} />
                </button>
              ))}
            </div>
            <Textarea
              className="mt-2"
              rows={3}
              value={reviewBody}
              onChange={(e) => setReviewBody(e.target.value)}
              placeholder="Share your thoughts…"
            />
            <Button size="sm" className="mt-2 rounded-full" onClick={() => submitReview.mutate()} disabled={submitReview.isPending}>
              Post review
            </Button>
          </div>
        )}

        <div className="mt-3 space-y-2">
          {(reviews.data ?? []).map((r) => {
            const p = r.profiles as unknown as { username: string; full_name: string } | null;
            return (
              <div key={r.id} className="rounded-2xl border border-border/60 p-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold">{p?.full_name || p?.username || "Reader"}</p>
                  <span className="flex items-center gap-1 text-[0.7rem] text-primary">
                    <Star className="h-3 w-3 fill-primary" /> {r.rating}
                  </span>
                </div>
                {r.body && <p className="mt-1 text-sm text-muted-foreground">{r.body}</p>}
                <p className="mt-1 text-[0.65rem] text-muted-foreground/70">{timeAgo(r.created_at)}</p>
              </div>
            );
          })}
          {!reviews.data?.length && <p className="text-xs text-muted-foreground">No reviews yet.</p>}
        </div>
      </section>
    </AppShell>
  );
}
