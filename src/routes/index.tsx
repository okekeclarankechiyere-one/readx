import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Flame, Sparkles, Gift, ArrowRight, BookOpen, Heart } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { BookCard } from "@/components/BookCard";
import { CoverImage } from "@/components/CoverImage";
import { fetchApprovedBooks, fetchGenres } from "@/lib/queries";
import { supabase } from "@/integrations/supabase/client";
import { useProfile } from "@/hooks/useAuth";
import { naira, compact } from "@/lib/format";
import { Skeleton } from "@/components/ui/skeleton";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "ReadX — Read & publish serialised novels" },
      {
        name: "description",
        content:
          "Discover trending African fiction, read chapter by chapter, and publish your own novels to earn on ReadX.",
      },
      { property: "og:title", content: "ReadX — Read & publish serialised novels" },
      {
        property: "og:description",
        content: "Trending fiction, free reads and a wallet that pays authors instantly.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Home,
});

function Row({
  title,
  icon,
  books,
  loading,
}: {
  title: string;
  icon: React.ReactNode;
  books: ReturnType<typeof Object> extends never ? never : any[];
  loading: boolean;
}) {
  return (
    <section className="mt-7">
      <div className="mb-3 flex items-center gap-2">
        <span className="text-primary">{icon}</span>
        <h2 className="font-display text-base font-bold">{title}</h2>
      </div>
      {loading ? (
        <div className="flex gap-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="aspect-[2/3] w-[7.5rem] rounded-xl" />
          ))}
        </div>
      ) : books.length === 0 ? (
        <p className="text-xs text-muted-foreground">Nothing here yet — check back soon.</p>
      ) : (
        <div className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {books.map((b) => (
            <BookCard key={b.id} book={b} />
          ))}
        </div>
      )}
    </section>
  );
}

function Home() {
  const { user, data: profile } = useProfile();
  const favGenres = (profile?.favourite_genres ?? []) as string[];

  const forYou = useQuery({
    queryKey: ["books", "for-you", favGenres.join(",")],
    enabled: favGenres.length > 0,
    queryFn: async () => {
      const lists = await Promise.all(
        favGenres.slice(0, 4).map((g) => fetchApprovedBooks({ genre: g, order: "reads_count", limit: 6 })),
      );
      const seen = new Set<string>();
      return lists
        .flat()
        .filter((b) => (seen.has(b.id) ? false : (seen.add(b.id), true)))
        .slice(0, 12);
    },
  });
  const trending = useQuery({
    queryKey: ["books", "trending"],
    queryFn: () => fetchApprovedBooks({ order: "reads_count", limit: 12 }),
  });
  const fresh = useQuery({
    queryKey: ["books", "new"],
    queryFn: () => fetchApprovedBooks({ order: "created_at", limit: 12 }),
  });
  const free = useQuery({
    queryKey: ["books", "free"],
    queryFn: () => fetchApprovedBooks({ free: true, order: "reads_count", limit: 12 }),
  });
  const genres = useQuery({ queryKey: ["genres"], queryFn: fetchGenres });

  const continueReading = useQuery({
    queryKey: ["continue", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("reading_progress")
        .select("book_id,chapter_number,percent,books(id,title,cover_url)")
        .order("last_read_at", { ascending: false })
        .limit(6);
      if (error) throw error;
      return data ?? [];
    },
  });

  const hero = trending.data?.[0];

  return (
    <AppShell>
      <section className="glass relative overflow-hidden rounded-3xl p-4">
        <div className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-primary/20 blur-2xl" />
        {hero ? (
          <div className="relative flex gap-4">
            <CoverImage path={hero.cover_url} title={hero.title} className="aspect-[2/3] w-24 shrink-0" />
            <div className="min-w-0">
              <p className="text-[0.65rem] font-semibold uppercase tracking-widest text-primary">
                Trending now
              </p>
              <h2 className="font-display mt-1 line-clamp-2 text-xl font-black leading-tight">
                {hero.title}
              </h2>
              <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{hero.description}</p>
              <p className="mt-2 text-[0.7rem] text-muted-foreground">
                {compact(hero.reads_count)} reads ·{" "}
                <span className={hero.is_free ? "text-success" : "text-primary"}>
                  {hero.is_free ? "Free" : naira(hero.price_kobo)}
                </span>
              </p>
              <Link
                to="/book/$bookId"
                params={{ bookId: hero.id }}
                className="mt-3 inline-flex items-center gap-1 rounded-full bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground"
              >
                Start reading <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        ) : (
          <div className="relative">
            <p className="text-[0.65rem] font-semibold uppercase tracking-widest text-primary">
              Welcome to ReadX
            </p>
            <h2 className="font-display mt-1 text-2xl font-black leading-tight">
              Stories worth staying up for
            </h2>
            <p className="mt-2 text-xs text-muted-foreground">
              Fresh serialised fiction lands here every week. Become an author and publish your own.
            </p>
            <Link
              to="/explore"
              className="mt-3 inline-flex items-center gap-1 rounded-full bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground"
            >
              Explore the catalogue <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        )}
      </section>

      <div className="-mx-4 mt-5 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {(genres.data ?? []).map((g) => (
          <Link
            key={g.slug}
            to="/explore"
            search={{ genre: g.slug }}
            className="shrink-0 rounded-full border border-border/70 bg-card px-3 py-1.5 text-[0.7rem] font-medium text-muted-foreground"
          >
            {g.name}
          </Link>
        ))}
      </div>

      {!!continueReading.data?.length && (
        <section className="mt-7">
          <div className="mb-3 flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-primary" />
            <h2 className="font-display text-base font-bold">Continue reading</h2>
          </div>
          <div className="space-y-2">
            {continueReading.data.map((p) => {
              const b = p.books as unknown as { id: string; title: string; cover_url: string | null } | null;
              if (!b) return null;
              return (
                <Link
                  key={p.book_id}
                  to="/read/$bookId"
                  params={{ bookId: b.id }}
                  className="glass flex items-center gap-3 rounded-2xl p-2.5"
                >
                  <CoverImage path={b.cover_url} title={b.title} className="aspect-[2/3] w-11 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-1 text-sm font-semibold">{b.title}</p>
                    <p className="text-[0.7rem] text-muted-foreground">
                      Chapter {p.chapter_number} · {Math.round(p.percent)}%
                    </p>
                    <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-secondary">
                      <div className="h-full bg-primary" style={{ width: `${Math.min(100, p.percent)}%` }} />
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {favGenres.length > 0 && !!forYou.data?.length && (
        <Row title="For you" icon={<Heart className="h-4 w-4" />} books={forYou.data} loading={forYou.isLoading} />
      )}
      <Row title="Trending" icon={<Flame className="h-4 w-4" />} books={trending.data ?? []} loading={trending.isLoading} />
      <Row title="New releases" icon={<Sparkles className="h-4 w-4" />} books={fresh.data ?? []} loading={fresh.isLoading} />
      <Row title="Free to read" icon={<Gift className="h-4 w-4" />} books={free.data ?? []} loading={free.isLoading} />
    </AppShell>
  );
}
