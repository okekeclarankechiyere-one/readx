import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  BookOpen,
  Coins,
  Flag,
  Loader2,
  Shield,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/layout/AppShell";
import { RequireAuth } from "@/components/RequireAuth";
import { supabase } from "@/integrations/supabase/client";
import { useIsStaff, useRoles } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { compact, naira, timeAgo, toKobo } from "@/lib/format";

export const Route = createFileRoute("/admin")({
  head: () => ({
    meta: [
      { title: "Admin Panel — ReadX" },
      { name: "description", content: "Moderate novels, review deposits and payouts, and manage ReadX users." },
      { property: "og:title", content: "Admin Panel — ReadX" },
      { property: "og:description", content: "Staff tools for moderation, finance and platform settings." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => (
    <RequireAuth>
      <AdminGate />
    </RequireAuth>
  ),
});

function AdminGate() {
  const { isLoading } = useRoles();
  const { isStaff, isAdmin } = useIsStaff();
  if (isLoading) {
    return (
      <AppShell title="Admin">
        <Skeleton className="h-40 w-full" />
      </AppShell>
    );
  }
  if (!isStaff) {
    return (
      <AppShell title="Admin">
        <div className="py-20 text-center">
          <Shield className="mx-auto mb-3 h-8 w-8 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">You don't have access to this area.</p>
        </div>
      </AppShell>
    );
  }
  return <AdminPage isAdmin={isAdmin} />;
}

function Stat({ label, value, icon: Icon }: { label: string; value: string; icon: typeof Users }) {
  return (
    <div className="rounded-2xl border border-border/60 p-3">
      <Icon className="mb-1.5 h-4 w-4 text-primary" />
      <p className="font-display text-lg font-bold leading-tight">{value}</p>
      <p className="text-xs text-muted-foreground">{label}</p>
    </div>
  );
}

type Stats = Record<string, number>;

function AdminPage({ isAdmin }: { isAdmin: boolean }) {
  const qc = useQueryClient();
  const invalidateAll = () => qc.invalidateQueries();

  const stats = useQuery({
    queryKey: ["admin-stats"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("admin_stats");
      if (error) throw error;
      return (data ?? {}) as unknown as Stats;
    },
  });

  const pendingBooks = useQuery({
    queryKey: ["admin-books"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("books")
        .select("id,title,genre,status,is_free,price_kobo,created_at,profiles!books_author_id_fkey(username)")
        .in("status", ["submitted", "under_review"])
        .order("submitted_at", { ascending: true });
      if (error) throw error;
      return data ?? [];
    },
  });

  const deposits = useQuery({
    queryKey: ["admin-deposits"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("deposits")
        .select(
          "id,amount_kobo,provider,currency,reference,status,failure_reason,created_at,profiles!deposits_user_id_fkey(username)",
        )
        .order("created_at", { ascending: false })
        .limit(30);
      if (error) throw error;
      return data ?? [];
    },
  });

  const withdrawals = useQuery({
    queryKey: ["admin-withdrawals"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("withdrawals")
        .select(
          "id,amount_kobo,bank_name,account_number,account_name,status,created_at,profiles!withdrawals_user_id_fkey(username)",
        )
        .in("status", ["REQUESTED", "PROCESSING"])
        .order("created_at");
      if (error) throw error;
      return data ?? [];
    },
  });

  const reports = useQuery({
    queryKey: ["admin-reports"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("reports")
        .select("id,reason,description,status,created_at,book_id,reported_user_id")
        .in("status", ["OPEN", "REVIEWING"])
        .order("created_at");
      if (error) throw error;
      return data ?? [];
    },
  });

  const [userSearch, setUserSearch] = useState("");
  const users = useQuery({
    queryKey: ["admin-users", userSearch],
    queryFn: async () => {
      let q = supabase
        .from("profiles")
        .select("id,username,full_name,is_author,suspended,created_at")
        .order("created_at", { ascending: false })
        .limit(25);
      if (userSearch.trim()) q = q.ilike("username", `%${userSearch.trim()}%`);
      const { data, error } = await q;
      if (error) throw error;
      return data ?? [];
    },
  });

  const settings = useQuery({
    queryKey: ["admin-settings"],
    queryFn: async () => {
      const { data, error } = await supabase.from("platform_settings").select("*").order("key");
      if (error) throw error;
      return data ?? [];
    },
  });

  const rpc = useMutation({
    mutationFn: async ({ fn, args }: { fn: string; args: Record<string, unknown> }) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { error } = await supabase.rpc(fn as any, args as any);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Done");
      invalidateAll();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const saveSetting = useMutation({
    mutationFn: async ({ key, value }: { key: string; value: string }) => {
      let parsed: unknown;
      try {
        parsed = JSON.parse(value);
      } catch {
        parsed = value;
      }
      const { error } = await supabase
        .from("platform_settings")
        .update({ value: parsed as never })
        .eq("key", key);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Setting saved");
      qc.invalidateQueries({ queryKey: ["admin-settings"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const s = stats.data ?? {};

  return (
    <AppShell title="Admin">
      <Tabs defaultValue="overview">
        <TabsList className="flex w-full overflow-x-auto">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="books">
            Books{pendingBooks.data?.length ? ` (${pendingBooks.data.length})` : ""}
          </TabsTrigger>
          <TabsTrigger value="money">Money</TabsTrigger>
          <TabsTrigger value="users">Users</TabsTrigger>
          <TabsTrigger value="reports">Reports</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="mt-4 space-y-4">
          {stats.isLoading ? (
            <Skeleton className="h-48 w-full" />
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3">
                <Stat label="Users" value={compact(s['total_users'])} icon={Users} />
                <Stat label="Active (30d)" value={compact(s['active_users'])} icon={TrendingUp} />
                <Stat label="Approved novels" value={compact(s['approved_books'])} icon={BookOpen} />
                <Stat label="Pending review" value={compact(s['pending_books'])} icon={Shield} />
                <Stat label="Gross sales" value={naira(s['gross_sales_kobo'])} icon={Coins} />
                <Stat label="Platform revenue" value={naira(s['platform_revenue_kobo'])} icon={Wallet} />
                <Stat label="Author earnings" value={naira(s['author_earnings_kobo'])} icon={Coins} />
                <Stat label="Open reports" value={compact(s['open_reports'])} icon={Flag} />
              </div>
              <div className="rounded-2xl border border-border/60 p-3 text-sm">
                <p className="mb-2 font-semibold">Queues</p>
                <ul className="space-y-1 text-muted-foreground">
                  <li>Pending deposits: {compact(s['pending_deposits'])}</li>
                  <li>Pending withdrawals: {compact(s['pending_withdrawals'])}</li>
                  <li>Referrals: {compact(s['referrals'])}</li>
                </ul>
              </div>
            </>
          )}
        </TabsContent>

        <TabsContent value="books" className="mt-4 space-y-3">
          {pendingBooks.isLoading ? (
            <Skeleton className="h-32 w-full" />
          ) : !pendingBooks.data?.length ? (
            <p className="py-12 text-center text-sm text-muted-foreground">No novels awaiting review.</p>
          ) : (
            pendingBooks.data.map((b) => (
              <div key={b.id} className="space-y-2 rounded-2xl border border-border/60 p-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold">{b.title}</p>
                    <p className="text-xs text-muted-foreground">
                      @{b.profiles?.username} · {b.genre} · {b.is_free ? "Free" : naira(b.price_kobo)}
                    </p>
                  </div>
                  <Badge variant="secondary">{b.status.replaceAll("_", " ")}</Badge>
                </div>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    className="flex-1"
                    onClick={() =>
                      rpc.mutate({
                        fn: "moderate_book",
                        args: { p_book_id: b.id, p_status: "approved", p_reason: null },
                      })
                    }
                  >
                    Approve
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    className="flex-1"
                    onClick={() => {
                      const reason = prompt("Rejection reason");
                      if (!reason) return;
                      rpc.mutate({
                        fn: "moderate_book",
                        args: { p_book_id: b.id, p_status: "rejected", p_reason: reason },
                      });
                    }}
                  >
                    Reject
                  </Button>
                </div>
              </div>
            ))
          )}
        </TabsContent>

        <TabsContent value="money" className="mt-4 space-y-5">
          <section className="space-y-3">
            <h2 className="font-display text-sm font-bold uppercase tracking-wide text-muted-foreground">
              Pending deposits
            </h2>
            {!deposits.data?.length ? (
              <p className="text-sm text-muted-foreground">No pending deposits.</p>
            ) : (
              deposits.data.map((d) => (
                <div key={d.id} className="space-y-2 rounded-2xl border border-border/60 p-3">
                  <div className="flex items-center justify-between">
                    <p className="font-semibold">{naira(d.amount_kobo)}</p>
                    <span className="text-xs text-muted-foreground">{timeAgo(d.created_at)}</span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    @{d.profiles?.username} · {d.sender_name ?? "—"} · ref {d.reference}
                  </p>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      className="flex-1"
                      onClick={() => rpc.mutate({ fn: "review_deposit", args: { p_id: d.id, p_approve: true, p_note: null } })}
                    >
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      className="flex-1"
                      onClick={() => {
                        const note = prompt("Reason for rejection") ?? "";
                        rpc.mutate({ fn: "review_deposit", args: { p_id: d.id, p_approve: false, p_note: note } });
                      }}
                    >
                      Reject
                    </Button>
                  </div>
                </div>
              ))
            )}
          </section>

          <section className="space-y-3">
            <h2 className="font-display text-sm font-bold uppercase tracking-wide text-muted-foreground">
              Withdrawal requests
            </h2>
            {!withdrawals.data?.length ? (
              <p className="text-sm text-muted-foreground">No pending payouts.</p>
            ) : (
              withdrawals.data.map((w) => (
                <div key={w.id} className="space-y-2 rounded-2xl border border-border/60 p-3">
                  <div className="flex items-center justify-between">
                    <p className="font-semibold">{naira(w.amount_kobo)}</p>
                    <Badge variant="secondary">{w.status}</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    @{w.profiles?.username} · {w.bank_name} · {w.account_number} · {w.account_name}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() =>
                        rpc.mutate({ fn: "process_withdrawal", args: { p_id: w.id, p_status: "PROCESSING", p_note: null } })
                      }
                    >
                      Processing
                    </Button>
                    <Button
                      size="sm"
                      onClick={() =>
                        rpc.mutate({ fn: "process_withdrawal", args: { p_id: w.id, p_status: "COMPLETED", p_note: null } })
                      }
                    >
                      Mark paid
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() => {
                        const note = prompt("Reason for rejection") ?? "";
                        rpc.mutate({ fn: "process_withdrawal", args: { p_id: w.id, p_status: "REJECTED", p_note: note } });
                      }}
                    >
                      Reject
                    </Button>
                  </div>
                </div>
              ))
            )}
          </section>

          {isAdmin && (
            <section className="space-y-3">
              <h2 className="font-display text-sm font-bold uppercase tracking-wide text-muted-foreground">
                Platform settings
              </h2>
              {settings.data?.map((row) => (
                <SettingRow
                  key={row.key}
                  settingKey={row.key}
                  value={JSON.stringify(row.value)}
                  onSave={(v) => saveSetting.mutate({ key: row.key, value: v })}
                  saving={saveSetting.isPending}
                />
              ))}
            </section>
          )}
        </TabsContent>

        <TabsContent value="users" className="mt-4 space-y-3">
          <Input
            placeholder="Search by username"
            value={userSearch}
            onChange={(e) => setUserSearch(e.target.value)}
          />
          {users.isLoading ? (
            <Skeleton className="h-32 w-full" />
          ) : (
            users.data?.map((u) => (
              <div key={u.id} className="space-y-2 rounded-2xl border border-border/60 p-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{u.full_name}</p>
                    <p className="truncate text-xs text-muted-foreground">@{u.username}</p>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    {u.is_author && <Badge variant="outline">Author</Badge>}
                    {u.suspended && <Badge variant="destructive">Suspended</Badge>}
                  </div>
                </div>
                {isAdmin && (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant={u.suspended ? "secondary" : "destructive"}
                      onClick={() =>
                        rpc.mutate({
                          fn: "set_user_suspended",
                          args: { p_user: u.id, p_suspended: !u.suspended },
                        })
                      }
                    >
                      {u.suspended ? "Unsuspend" : "Suspend"}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        rpc.mutate({ fn: "set_user_role", args: { p_user: u.id, p_role: "moderator", p_grant: true } })
                      }
                    >
                      Make moderator
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        const amount = prompt("Adjust wallet by (₦, negative to debit)");
                        if (!amount) return;
                        const note = prompt("Note") ?? "Admin adjustment";
                        rpc.mutate({
                          fn: "admin_adjust_wallet",
                          args: {
                            p_user: u.id,
                            p_amount_kobo: toKobo(amount) * (amount.trim().startsWith("-") ? -1 : 1),
                            p_note: note,
                            p_target: "balance_kobo",
                          },
                        });
                      }}
                    >
                      Adjust wallet
                    </Button>
                  </div>
                )}
              </div>
            ))
          )}
        </TabsContent>

        <TabsContent value="reports" className="mt-4 space-y-3">
          {!reports.data?.length ? (
            <p className="py-12 text-center text-sm text-muted-foreground">No open reports.</p>
          ) : (
            reports.data.map((r) => (
              <div key={r.id} className="space-y-2 rounded-2xl border border-border/60 p-3">
                <div className="flex items-center justify-between">
                  <p className="font-semibold">{r.reason}</p>
                  <Badge variant="secondary">{r.status}</Badge>
                </div>
                <p className="text-sm text-muted-foreground">{r.description}</p>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    className="flex-1"
                    onClick={async () => {
                      const response = prompt("Resolution note") ?? "";
                      const { error } = await supabase
                        .from("reports")
                        .update({ status: "RESOLVED", admin_response: response })
                        .eq("id", r.id);
                      if (error) toast.error(error.message);
                      else {
                        toast.success("Resolved");
                        invalidateAll();
                      }
                    }}
                  >
                    Resolve
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="flex-1"
                    onClick={async () => {
                      const { error } = await supabase.from("reports").update({ status: "DISMISSED" }).eq("id", r.id);
                      if (error) toast.error(error.message);
                      else {
                        toast.success("Dismissed");
                        invalidateAll();
                      }
                    }}
                  >
                    Dismiss
                  </Button>
                </div>
              </div>
            ))
          )}
        </TabsContent>
      </Tabs>

      {rpc.isPending && (
        <div className="fixed inset-x-0 bottom-24 flex justify-center">
          <span className="flex items-center gap-2 rounded-full bg-card px-4 py-2 text-xs shadow-lg">
            <Loader2 className="h-3 w-3 animate-spin" /> Working…
          </span>
        </div>
      )}
    </AppShell>
  );
}

function SettingRow({
  settingKey,
  value,
  onSave,
  saving,
}: {
  settingKey: string;
  value: string;
  onSave: (v: string) => void;
  saving: boolean;
}) {
  const [v, setV] = useState(value);
  return (
    <div className="space-y-1.5 rounded-2xl border border-border/60 p-3">
      <Label htmlFor={settingKey} className="text-xs">
        {settingKey}
      </Label>
      <div className="flex gap-2">
        <Input id={settingKey} value={v} onChange={(e) => setV(e.target.value)} />
        <Button size="sm" onClick={() => onSave(v)} disabled={saving || v === value}>
          Save
        </Button>
      </div>
    </div>
  );
}
