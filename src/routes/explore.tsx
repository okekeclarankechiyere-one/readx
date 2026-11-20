import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { BookCard } from "@/components/BookCard";
import { UserAvatar } from "@/components/UserAvatar";
import { fetchApprovedBooks, fetchGenres } from "@/lib/queries";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

type Search = { genre?: string | undefined; q?: string | undefined };

export const Route = createFileRoute("/explore")({
  validateSearch: (search: Record<string, unknown>): Search => ({
    ...(typeof search["genre"] === "string" && search["genre"] ? { genre: search["genre"] as string } : {}),
    ...(typeof search["q"] === "string" && search["q"] ? { q: search["q"] as string } : {}),
  }),
  head: () => ({
    meta: [
      { title: "Explore novels by genre — ReadX" },
      {
        name: "description",
        content: "Search ReadX's catalogue of serialised novels, filter by genre and find your next free or paid read.",
      },
      { property: "og:title", content: "Explore novels by genre — ReadX" },
      { property: "og:description", content: "Search and filter thousands of serialised chapters." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Explore,
});

function Explore() {
  const { genre, q } = Route.useSearch();
  const navigate = Route.useNavigate();
  const [term, setTerm] = useState(q ?? "");
  const [priceFilter, setPriceFilter] = useState<"all" | "free" | "paid">("all");
  const [format, setFormat] = useState<"all" | "novel" | "comic">("all");

  const genres = useQuery({ queryKey: ["genres"], queryFn: fetchGenres });
  const authorSearch = useQuery({
    queryKey: ["explore-authors", q],
    enabled: !!q?.trim(),
    queryFn: async () => {
      const searchTerm = q?.trim();
      if (!searchTerm) return [];
      const [byName, byUsername] = await Promise.all([
        supabase
          .from("profiles")
          .select("id,full_name,username,avatar_url")
          .eq("is_author", true)
          .ilike("full_name", `%${searchTerm}%`)
          .limit(12),
        supabase
          .from("profiles")
          .select("id,full_name,username,avatar_url")
          .eq("is_author", true)
          .ilike("username", `%${searchTerm}%`)
          .limit(12),
      ]);
      if (byName.error) throw byName.error;
      if (byUsername.error) throw byUsername.error;
      return Array.from(new Map([...(byName.data ?? []), ...(byUsername.data ?? [])].map((author) => [author.id, author])).values());
    },
  });
  const books = useQuery({
    queryKey: ["explore", genre, q, priceFilter, format],
    queryFn: () =>
      fetchApprovedBooks({
        ...(genre ? { genre } : {}),
        ...(q ? { search: q } : {}),
        ...(priceFilter === "all" ? {} : { free: priceFilter === "free" }),
        ...(format === "all" ? {} : { format }),
        order: "reads_count",
        limit: 60,
      }),
  });

  function submit(e: React.FormEvent) {
    e.preventDefault();
    navigate({ to: ".", search: { ...(genre ? { genre } : {}), ...(term ? { q: term } : {}) } });
  }

  const chip = (active: boolean) =>
    cn(
      "shrink-0 rounded-full border px-3 py-1.5 text-[0.7rem] font-semibold capitalize",
      active ? "border-primary bg-primary/15 text-primary" : "border-border/70 bg-card text-muted-foreground",
    );

  return (
    <AppShell title="Explore">
      <form onSubmit={submit} className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={term}
          onChange={(e) => setTerm(e.target.value)}
          placeholder="Search books or authors"
          className="pl-9"
        />
      </form>

      <div className="mt-4 grid grid-cols-3 gap-2">
        {(["all", "novel", "comic"] as const).map((f) => (
          <button key={f} onClick={() => setFormat(f)} className={chip(format === f)}>
            {f === "all" ? "All" : f === "novel" ? "Novels" : "Comics"}
          </button>
        ))}
      </div>

      <div className="-mx-4 mt-2 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {(["all", "free", "paid"] as const).map((p) => (
          <button key={p} onClick={() => setPriceFilter(p)} className={chip(priceFilter === p)}>
            {p}
          </button>
        ))}
      </div>


      <div className="-mx-4 mt-2 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <button
          onClick={() => navigate({ to: ".", search: { ...(q ? { q } : {}) } })}
          className={cn(
            "shrink-0 rounded-full border px-3 py-1.5 text-[0.7rem] font-medium",
            !genre ? "border-primary bg-primary/15 text-primary" : "border-border/70 bg-card text-muted-foreground",
          )}
        >
          All genres
        </button>
        {(genres.data ?? []).map((g) => (
          <button
            key={g.slug}
            onClick={() => navigate({ to: ".", search: { ...(q ? { q } : {}), genre: g.slug } })}
            className={cn(
              "shrink-0 rounded-full border px-3 py-1.5 text-[0.7rem] font-medium",
              genre === g.slug
                ? "border-primary bg-primary/15 text-primary"
                : "border-border/70 bg-card text-muted-foreground",
            )}
          >
            {g.name}
          </button>
        ))}
      </div>

      {!!q?.trim() && (
        <section className="mt-5">
          <h2 className="font-display mb-3 text-base font-bold">Authors</h2>
          {authorSearch.isLoading ? (
            <div className="space-y-2">
              {[0, 1].map((i) => <Skeleton key={i} className="h-16 rounded-xl" />)}
            </div>
          ) : authorSearch.data?.length ? (
            <div className="divide-y divide-border/60">
              {authorSearch.data.map((author) => (
                <Link
                  key={author.id}
                  to="/author/$authorId"
                  params={{ authorId: author.id }}
                  className="flex items-center gap-3 py-3"
                >
                  <UserAvatar path={author.avatar_url} className="h-11 w-11 shrink-0" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{author.full_name || author.username}</span>
                    <span className="block truncate text-xs text-muted-foreground">@{author.username}</span>
                  </span>
                  <span className="text-xs font-medium text-primary">View profile</span>
                </Link>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">No authors found for that name.</p>
          )}
        </section>
      )}

      {books.isLoading ? (
        <div className="mt-5 grid grid-cols-3 gap-3">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="aspect-[2/3] rounded-xl" />
          ))}
        </div>
      ) : (books.data ?? []).length === 0 ? (
        <p className="mt-8 text-center text-sm text-muted-foreground">No books match that search yet.</p>
      ) : (
        <div className="mt-5 grid grid-cols-3 gap-3">
          {books.data!.map((b) => (
            <BookCard key={b.id} book={b} className="w-full" />
          ))}
        </div>
      )}
    </AppShell>
  );
}
