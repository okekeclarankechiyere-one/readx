import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BellOff, CheckCheck, Trash2 } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { RequireAuth } from "@/components/RequireAuth";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { supabase } from "@/integrations/supabase/client";
import { useSession } from "@/hooks/useAuth";
import { timeAgo } from "@/lib/format";
import { toast } from "sonner";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/notifications")({
  head: () => ({
    meta: [
      { title: "Notifications — ReadX" },
      {
        name: "description",
        content: "Purchases, wallet updates, moderation decisions and new chapters from authors you follow.",
      },
      { property: "og:title", content: "Notifications — ReadX" },
      { property: "og:description", content: "Everything happening on your ReadX account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: () => (
    <RequireAuth>
      <NotificationsPage />
    </RequireAuth>
  ),
});

function NotificationsPage() {
  const { user } = useSession();
  const qc = useQueryClient();

  const list = useQuery({
    queryKey: ["notifications", user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("notifications")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      return data ?? [];
    },
  });

  const markAll = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("mark_all_notifications_read");
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["notifications"] }),
  });

  const clearAll = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("clear_my_notifications");
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Notifications cleared");
      qc.invalidateQueries({ queryKey: ["notifications"] });
    },
  });

  const markOne = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("notifications").update({ read: true }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["notifications"] }),
  });

  const unread = list.data?.filter((n) => !n.read).length ?? 0;

  return (
    <AppShell title="Notifications">
      {!!unread && (
        <Button
          variant="secondary"
          size="sm"
          className="mb-3 w-full"
          disabled={markAll.isPending}
          onClick={() => markAll.mutate()}
        >
          <CheckCheck className="mr-2 h-4 w-4" /> Mark all {unread} as read
        </Button>
      )}

      {!!list.data?.length && (
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              className="mb-3 w-full text-destructive"
              disabled={clearAll.isPending}
            >
              <Trash2 className="mr-2 h-4 w-4" /> Clear all notifications
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Clear all notifications?</AlertDialogTitle>
              <AlertDialogDescription>
                This removes every notification on your account, read and unread. This cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Keep them</AlertDialogCancel>
              <AlertDialogAction
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                onClick={() => clearAll.mutate()}
              >
                Clear all
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}

      {list.isLoading ? (
        <div className="space-y-2">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-20 w-full rounded-2xl" />
          ))}
        </div>
      ) : !list.data?.length ? (
        <div className="glass flex flex-col items-center gap-2 rounded-3xl p-10 text-center">
          <BellOff className="h-7 w-7 text-muted-foreground" />
          <p className="text-sm font-semibold">No notifications yet</p>
          <p className="text-xs text-muted-foreground">
            Purchases, wallet activity and author updates will show up here.
          </p>
        </div>
      ) : (
        <ul className="space-y-2">
          {list.data.map((n) => {
            const body = (
              <div
                className={cn(
                  "glass rounded-2xl p-4 transition-colors",
                  !n.read && "border-primary/40 bg-primary/5",
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <p className="text-sm font-semibold leading-snug">{n.title}</p>
                  {!n.read && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary" />}
                </div>
                {n.body && <p className="mt-1 text-xs text-muted-foreground">{n.body}</p>}
                <p className="mt-2 text-[0.65rem] uppercase tracking-wide text-muted-foreground">
                  {n.type} · {timeAgo(n.created_at)}
                </p>
              </div>
            );
            return (
              <li key={n.id} onClick={() => !n.read && markOne.mutate(n.id)}>
                {n.link ? (
                  <Link to={n.link} className="block">
                    {body}
                  </Link>
                ) : (
                  body
                )}
              </li>
            );
          })}
        </ul>
      )}
    </AppShell>
  );
}
