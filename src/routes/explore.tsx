import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { BookCard } from "@/components/BookCard";
import { fetchApprovedBooks, fetchGenres } from "@/lib/queries";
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
          placeholder="Search titles and stories"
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

      {books.isLoading ? (
        <div className="mt-5 grid grid-cols-3 gap-3">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="aspect-[2/3] rounded-xl" />
          ))}
        </div>
      ) : (books.data ?? []).length === 0 ? (
        <p className="mt-8 text-center text-sm text-muted-foreground">
          No books match that search yet.
        </p>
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
