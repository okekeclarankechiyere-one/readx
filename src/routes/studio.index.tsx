import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpen, Coins, Eye, Feather, Loader2, Plus, Star, UserPlus, Users } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/layout/AppShell";
import { RequireAuth } from "@/components/RequireAuth";
import { supabase } from "@/integrations/supabase/client";
import { useProfile, useSession } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { compact, naira, rating } from "@/lib/format";

export const Route = createFileRoute("/studio/")({
  head: () => ({
    meta: [
      { title: "Author Studio — ReadX" },
      {
        name: "description",
        content: "Write, publish and track your novels on ReadX. Manage chapters, pricing and author earnings.",
      },
      { property: "og:title", content: "Author Studio — ReadX" },
      { property: "og:description", content: "Publish serialised novels and earn from every chapter sold." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: () => (
    <RequireAuth>
      <StudioPage />
    </RequireAuth>
  ),
});

const STATUS_VARIANT: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  approved: "default",
  draft: "outline",
  submitted: "secondary",
  under_review: "secondary",
  rejected: "destructive",
  unpublished: "outline",
};

function StudioPage() {
  const { user } = useSession();
  const { data: profile, isLoading: profileLoading } = useProfile();
  const qc = useQueryClient();
  const navigate = useNavigate();

  const books = useQuery({
    queryKey: ["studio-books", user?.id],
    enabled: !!user && !!profile?.is_author,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("books")
        .select("*")
        .eq("author_id", user!.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  const stats = useQuery({
    queryKey: ["author-stats", user?.id],
    enabled: !!user && !!profile?.is_author,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("author_stats", { p_author: user!.id });
      if (error) throw error;
      return (data ?? {}) as Record<string, number>;
    },
  });

  const follows = useQuery({
    queryKey: ["studio-follows", user?.id],
    enabled: !!user && !!profile?.is_author,
    queryFn: async () => {
      const [{ count: followers, error: e1 }, { count: following, error: e2 }] = await Promise.all([
        supabase.from("follows").select("*", { count: "exact", head: true }).eq("author_id", user!.id),
        supabase.from("follows").select("*", { count: "exact", head: true }).eq("follower_id", user!.id),
      ]);
      if (e1) throw e1;
      if (e2) throw e2;
      return { followers: followers ?? 0, following: following ?? 0 };
    },
  });

  const becomeAuthor = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("become_author");
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("You're an author now — start writing");
      qc.invalidateQueries();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const createBook = useMutation({
    mutationFn: async () => {
      const { data: genre, error: genreError } = await supabase
        .from("genres")
        .select("slug")
        .order("sort_order")
        .limit(1)
        .maybeSingle();
      if (genreError) throw genreError;
      if (!genre) throw new Error("No genres are available yet. Please try again later.");
      const { data, error } = await supabase
        .from("books")
        .insert({ author_id: user!.id, title: "Untitled novel", description: "", genre: genre.slug })
        .select("id")
        .single();
      if (error) throw error;
      return data.id as string;
    },

    onSuccess: (id) => navigate({ to: "/studio/book/$bookId", params: { bookId: id } }),
    onError: (e: Error) => toast.error(e.message),
  });

  if (profileLoading) {
    return (
      <AppShell title="Studio">
        <Skeleton className="h-40 w-full rounded-3xl" />
      </AppShell>
    );
  }

  if (!profile?.is_author) {
    return (
      <AppShell title="Author Studio">
        <div className="glass mt-6 rounded-3xl p-6 text-center">
          <span className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/15">
            <Feather className="h-7 w-7 text-primary" />
          </span>
          <h2 className="font-display text-xl font-bold">Become an author</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Publish serialised novels, set your price per book and earn from every sale.
          </p>
          <Button className="mt-5 w-full" onClick={() => becomeAuthor.mutate()} disabled={becomeAuthor.isPending}>
            {becomeAuthor.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Start writing
          </Button>
        </div>
      </AppShell>
    );
  }

  const s = stats.data ?? {};

  return (
    <AppShell title="Author Studio">
      <div className="grid grid-cols-2 gap-3">
        <StatCard icon={<Coins className="h-4 w-4" />} label="Earnings" value={naira(Number(s['earnings_kobo'] ?? 0))} />
        <StatCard icon={<BookOpen className="h-4 w-4" />} label="Books" value={String(s['books'] ?? 0)} />
        <StatCard icon={<Eye className="h-4 w-4" />} label="Reads" value={compact(Number(s['reads'] ?? 0))} />
        <StatCard icon={<Star className="h-4 w-4" />} label="Sales" value={compact(Number(s['sales'] ?? 0))} />
        <Link
          to="/author/$authorId"
          params={{ authorId: user!.id }}
          className="glass rounded-2xl p-3"
        >
          <p className="flex items-center gap-1.5 text-[0.7rem] text-muted-foreground">
            <Users className="h-4 w-4" /> Followers
          </p>
          <p className="font-display mt-1 text-lg font-bold">
            {compact(follows.data?.followers ?? 0)}
          </p>
        </Link>
        <Link
          to="/author/$authorId"
          params={{ authorId: user!.id }}
          className="glass rounded-2xl p-3"
        >
          <p className="flex items-center gap-1.5 text-[0.7rem] text-muted-foreground">
            <UserPlus className="h-4 w-4" /> Following
          </p>
          <p className="font-display mt-1 text-lg font-bold">
            {compact(follows.data?.following ?? 0)}
          </p>
        </Link>
      </div>

      <Button className="mt-5 w-full" onClick={() => createBook.mutate()} disabled={createBook.isPending}>
        {createBook.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Plus className="mr-2 h-4 w-4" />}
        New novel
      </Button>

      <section className="mt-6">
        <h2 className="font-display mb-2 text-sm font-bold">Your novels</h2>
        {books.isLoading ? (
          <div className="space-y-2">
            {[0, 1].map((i) => (
              <Skeleton key={i} className="h-20 w-full rounded-2xl" />
            ))}
          </div>
        ) : !books.data?.length ? (
          <p className="glass rounded-2xl p-6 text-center text-sm text-muted-foreground">
            No novels yet. Create your first one above.
          </p>
        ) : (
          <div className="space-y-2">
            {books.data.map((b) => (
              <Link
                key={b.id}
                to="/studio/book/$bookId"
                params={{ bookId: b.id }}
                className="glass flex items-center justify-between gap-3 rounded-2xl p-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{b.title}</p>
                  <p className="mt-0.5 text-[0.7rem] text-muted-foreground">
                    {b.is_free ? "Free" : naira(b.price_kobo)} · {compact(b.reads_count)} reads ·{" "}
                    {rating(b.rating_sum, b.rating_count)}★
                  </p>
                </div>
                <Badge variant={STATUS_VARIANT[b.status] ?? "secondary"}>{b.status.replaceAll("_", " ")}</Badge>
              </Link>
            ))}
          </div>
        )}
      </section>
    </AppShell>
  );
}

function StatCard({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="glass rounded-2xl p-3">
      <p className="flex items-center gap-1.5 text-[0.7rem] text-muted-foreground">
        {icon} {label}
      </p>
      <p className="font-display mt-1 text-lg font-bold">{value}</p>
    </div>
  );
}
