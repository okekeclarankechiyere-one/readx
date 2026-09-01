import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Library as LibraryIcon, BookOpen, ShoppingBag, Bookmark } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { CoverImage } from "@/components/CoverImage";
import { RequireAuth } from "@/components/RequireAuth";
import { supabase } from "@/integrations/supabase/client";
import { useSession } from "@/hooks/useAuth";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { timeAgo } from "@/lib/format";

export const Route = createFileRoute("/library")({
  head: () => ({
    meta: [
      { title: "Your library — ReadX" },
      {
        name: "description",
        content: "Every novel you saved, purchased or started reading on ReadX, in one place.",
      },
      { property: "og:title", content: "Your library — ReadX" },
      { property: "og:description", content: "Saved, purchased and in-progress novels." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: () => (
    <RequireAuth>
      <LibraryPage />
    </RequireAuth>
  ),
});

type Book = { id: string; title: string; cover_url: string | null; genre: string };

function BookList({
  rows,
  loading,
  empty,
  to,
}: {
  rows: { book: Book | null; meta?: string }[];
  loading: boolean;
  empty: string;
  to: "/book/$bookId" | "/read/$bookId";
}) {
  if (loading) {
    return (
      <div className="space-y-2">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-20 w-full rounded-2xl" />
        ))}
      </div>
    );
  }
  if (!rows.length) {
    return (
      <div className="glass mt-4 rounded-2xl p-6 text-center">
        <p className="text-sm text-muted-foreground">{empty}</p>
        <Link
          to="/explore"
          className="mt-3 inline-block rounded-full bg-primary px-4 py-2 text-xs font-bold text-primary-foreground"
        >
          Browse novels
        </Link>
      </div>
    );
  }
  return (
    <div className="space-y-2">
      {rows.map(({ book, meta }) =>
        book ? (
          <Link
            key={book.id + (meta ?? "")}
            to={to}
            params={{ bookId: book.id }}
            className="glass flex items-center gap-3 rounded-2xl p-2.5"
          >
            <CoverImage path={book.cover_url} title={book.title} className="aspect-[2/3] w-12 shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="line-clamp-1 text-sm font-semibold">{book.title}</p>
              <p className="text-[0.7rem] capitalize text-muted-foreground">{book.genre}</p>
              {meta && <p className="mt-0.5 text-[0.7rem] text-primary">{meta}</p>}
            </div>
          </Link>
        ) : null,
      )}
    </div>
  );
}

function LibraryPage() {
  const { user } = useSession();

  const saved = useQuery({
    queryKey: ["library", user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("library")
        .select("created_at,books(id,title,cover_url,genre)")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []).map((r) => ({ book: r.books as unknown as Book, meta: `Saved ${timeAgo(r.created_at)}` }));
    },
  });

  const purchased = useQuery({
    queryKey: ["purchases", user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("purchases")
        .select("created_at,books(id,title,cover_url,genre)")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []).map((r) => ({ book: r.books as unknown as Book, meta: `Bought ${timeAgo(r.created_at)}` }));
    },
  });

  const reading = useQuery({
    queryKey: ["progress", user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("reading_progress")
        .select("chapter_number,percent,last_read_at,books(id,title,cover_url,genre)")
        .order("last_read_at", { ascending: false });
      if (error) throw error;
      return (data ?? []).map((r) => ({
        book: r.books as unknown as Book,
        meta: `Chapter ${r.chapter_number} · ${Math.round(r.percent)}%`,
      }));
    },
  });

  const bookmarks = useQuery({
    queryKey: ["bookmarks", user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("bookmarks")
        .select("created_at,chapters(chapter_number,title),books(id,title,cover_url,genre)")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []).map((r) => {
        const ch = r.chapters as unknown as { chapter_number: number; title: string } | null;
        return {
          book: r.books as unknown as Book,
          meta: ch ? `Ch ${ch.chapter_number} · ${ch.title}` : `Saved ${timeAgo(r.created_at)}`,
        };
      });
    },
  });

  return (
    <AppShell title="Library">
      <Tabs defaultValue="reading">
        <TabsList className="w-full">
          <TabsTrigger value="reading" className="flex-1 gap-1 text-xs">
            <BookOpen className="h-3.5 w-3.5" /> Reading
          </TabsTrigger>
          <TabsTrigger value="saved" className="flex-1 gap-1 text-xs">
            <LibraryIcon className="h-3.5 w-3.5" /> Saved
          </TabsTrigger>
          <TabsTrigger value="bought" className="flex-1 gap-1 text-xs">
            <ShoppingBag className="h-3.5 w-3.5" /> Bought
          </TabsTrigger>
          <TabsTrigger value="marks" className="flex-1 gap-1 text-xs">
            <Bookmark className="h-3.5 w-3.5" /> Marks
          </TabsTrigger>
        </TabsList>
        <TabsContent value="reading" className="mt-4">
          <BookList rows={reading.data ?? []} loading={reading.isLoading} to="/read/$bookId" empty="You haven't started a novel yet." />
        </TabsContent>
        <TabsContent value="saved" className="mt-4">
          <BookList rows={saved.data ?? []} loading={saved.isLoading} to="/book/$bookId" empty="Nothing saved yet." />
        </TabsContent>
        <TabsContent value="bought" className="mt-4">
          <BookList rows={purchased.data ?? []} loading={purchased.isLoading} to="/read/$bookId" empty="No purchases yet." />
        </TabsContent>
        <TabsContent value="marks" className="mt-4">
          <BookList rows={bookmarks.data ?? []} loading={bookmarks.isLoading} to="/read/$bookId" empty="No bookmarks yet." />
        </TabsContent>
      </Tabs>
    </AppShell>
  );
}
