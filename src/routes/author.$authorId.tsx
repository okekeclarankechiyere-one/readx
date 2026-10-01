import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { UserAvatar } from "@/components/UserAvatar";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { UserPlus, Users } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/layout/AppShell";
import { BookCard } from "@/components/BookCard";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/integrations/supabase/client";
import { useSession } from "@/hooks/useAuth";
import { BOOK_SELECT, type BookRow } from "@/lib/queries";
import { compact } from "@/lib/format";

export const Route = createFileRoute("/author/$authorId")({
  head: () => ({
    meta: [
      { title: "Author profile — ReadX" },
      {
        name: "description",
        content: "Browse every novel by this ReadX author, follow them and get notified about new chapters.",
      },
      { property: "og:title", content: "Author profile — ReadX" },
      { property: "og:description", content: "Novels, followers and latest releases from this ReadX author." },
      { property: "og:type", content: "profile" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthorPage,
});

function AuthorPage() {
  const { authorId } = Route.useParams();
  const { user } = useSession();
  const qc = useQueryClient();

  const author = useQuery({
    queryKey: ["author", authorId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("id,full_name,username,bio,avatar_url,country")
        .eq("id", authorId)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const books = useQuery({
    queryKey: ["author-books", authorId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("books")
        .select(BOOK_SELECT)
        .eq("author_id", authorId)
        .eq("status", "approved")
        .order("published_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as BookRow[];
    },
  });

  const followers = useQuery({
    queryKey: ["followers", authorId],
    queryFn: async () => {
      const { count, error } = await supabase
        .from("follows")
        .select("follower_id", { count: "exact", head: true })
        .eq("author_id", authorId);
      if (error) throw error;
      return count ?? 0;
    },
  });

  const following = useQuery({
    queryKey: ["following", authorId, user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("follows")
        .select("author_id")
        .eq("author_id", authorId)
        .eq("follower_id", user!.id)
        .maybeSingle();
      if (error) throw error;
      return !!data;
    },
  });

  const isMe = user?.id === authorId;
  const [tab, setTab] = useState<"followers" | "following">("followers");
  type FRow = {
    created_at: string;
    profiles: { id: string; full_name: string | null; username: string; avatar_url: string | null } | null;
  };

  const followerList = useQuery({
    queryKey: ["follower-list", authorId],
    enabled: isMe,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("follows")
        .select("created_at, profiles!follows_follower_id_fkey(id,full_name,username,avatar_url)")
        .eq("author_id", authorId)
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      return (data ?? []) as unknown as FRow[];
    },
  });

  const followingList = useQuery({
    queryKey: ["following-list", authorId],
    enabled: isMe,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("follows")
        .select("created_at, profiles!follows_author_id_fkey(id,full_name,username,avatar_url)")
        .eq("follower_id", authorId)
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      return (data ?? []) as unknown as FRow[];
    },
  });

  const toggleFollow = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("Sign in to follow authors");
      if (following.data) {
        const { error } = await supabase
          .from("follows")
          .delete()
          .eq("author_id", authorId)
          .eq("follower_id", user.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("follows")
          .insert({ author_id: authorId, follower_id: user.id });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["following", authorId] });
      qc.invalidateQueries({ queryKey: ["followers", authorId] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const totalReads = (books.data ?? []).reduce((s, b) => s + Number(b.reads_count ?? 0), 0);

  return (
    <AppShell title="Author">
      {author.isLoading ? (
        <Skeleton className="h-28 w-full rounded-2xl" />
      ) : !author.data ? (
        <p className="py-16 text-center text-sm text-muted-foreground">Author not found.</p>
      ) : (
        <>
          <section className="glass rounded-3xl p-4">
            <div className="flex items-start gap-3">
              {author.data.avatar_url ? (
                <UserAvatar path={author.data.avatar_url} className="h-14 w-14 shrink-0 rounded-full" />
              ) : (
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-secondary text-lg font-black">
                  {(author.data.full_name || author.data.username || "?").charAt(0).toUpperCase()}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <h1 className="font-display truncate text-lg font-bold">
                  {author.data.full_name || author.data.username}
                </h1>
                <p className="text-xs text-muted-foreground">@{author.data.username}</p>
                {author.data.bio && (
                  <p className="mt-1.5 text-xs text-muted-foreground">{author.data.bio}</p>
                )}
              </div>
              {user?.id !== authorId && (
                <Button
                  size="sm"
                  variant={following.data ? "secondary" : "default"}
                  className="rounded-full"
                  onClick={() => toggleFollow.mutate()}
                  disabled={toggleFollow.isPending}
                >
                  {following.data ? (
                    <Users className="mr-1 h-3.5 w-3.5" />
                  ) : (
                    <UserPlus className="mr-1 h-3.5 w-3.5" />
                  )}
                  {following.data ? "Following" : "Follow"}
                </Button>
              )}
            </div>
            <div className="mt-4 grid grid-cols-3 gap-2 text-center">
              {[
                { label: "Novels", value: compact(books.data?.length ?? 0) },
                { label: "Followers", value: compact(followers.data ?? 0) },
                { label: "Reads", value: compact(totalReads) },
              ].map((s) => (
                <div key={s.label} className="rounded-2xl border border-border/60 py-2">
                  <p className="font-display text-base font-bold">{s.value}</p>
                  <p className="text-[0.65rem] text-muted-foreground">{s.label}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="mt-6">
            <h2 className="font-display mb-3 text-base font-bold">Novels</h2>
            {books.isLoading ? (
              <div className="grid grid-cols-3 gap-3">
                {[0, 1, 2].map((i) => (
                  <Skeleton key={i} className="aspect-[2/3] w-full rounded-xl" />
                ))}
              </div>
            ) : books.data?.length ? (
              <div className="grid grid-cols-3 gap-3">
                {books.data.map((b) => (
                  <BookCard key={b.id} book={b} className="w-full" />
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">No published novels yet.</p>
            )}
          </section>

          {isMe && (
            <section className="mt-6">
              <div className="mb-3 flex gap-2">
                {(["followers", "following"] as const).map((t) => (
                  <button
                    key={t}
                    onClick={() => setTab(t)}
                    className={`rounded-full border px-3 py-1.5 text-xs font-semibold capitalize ${
                      tab === t ? "border-primary bg-primary/15 text-primary" : "border-border/70 text-muted-foreground"
                    }`}
                  >
                    {t} ({(t === "followers" ? followerList.data : followingList.data)?.length ?? 0})
                  </button>
                ))}
              </div>
              {(() => {
                const list = tab === "followers" ? followerList : followingList;
                if (list.isLoading) return <Skeleton className="h-16 w-full rounded-2xl" />;
                const rows = (list.data ?? []).filter((f) => f.profiles);
                if (!rows.length)
                  return (
                    <p className="text-xs text-muted-foreground">
                      {tab === "followers" ? "No followers yet." : "Not following anyone yet."}
                    </p>
                  );
                return (
                  <div className="space-y-2">
                    {rows.map((f) => (
                      <Link
                        key={f.profiles!.id}
                        to="/author/$authorId"
                        params={{ authorId: f.profiles!.id }}
                        className="glass flex items-center gap-3 rounded-2xl p-3"
                      >
                        <UserAvatar path={f.profiles!.avatar_url} className="h-9 w-9 shrink-0 rounded-full" />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold">
                            {f.profiles!.full_name || f.profiles!.username}
                          </p>
                          <p className="truncate text-[0.7rem] text-muted-foreground">@{f.profiles!.username}</p>
                        </div>
                      </Link>
                    ))}
                  </div>
                );
              })()}
            </section>
          )}
        </>
      )}
    </AppShell>
  );
}
