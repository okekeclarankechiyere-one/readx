import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  BookOpen,
  Coins,
  Eye,
  Flag,
  Fingerprint,
  Loader2,
  Shield,
  Trash2,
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
import { AiScanner } from "@/components/admin/AiScanner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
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
import { compact, naira, timeAgo, toKobo } from "@/lib/format";
import { groupSharedDeviceSignals } from "@/lib/device-signal";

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

  const adminTxns = useQuery({
    queryKey: ["admin-txns"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("wallet_transactions")
        .select(
          "id,type,amount_kobo,description,created_at,profiles!wallet_transactions_user_id_fkey(username)",
        )
        .order("created_at", { ascending: false })
        .limit(30);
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

  const deviceSignals = useQuery({
    queryKey: ["admin-device-signals"],
    queryFn: async () => {
      const pageSize = 1000;
      const queryPage = (from: number) =>
        supabase
          .from("device_signals")
          .select("user_id,device_hash,last_seen,profiles!device_signals_user_id_fkey(username,full_name)")
          .order("last_seen", { ascending: false })
          .range(from, from + pageSize - 1);
      const rows: NonNullable<Awaited<ReturnType<typeof queryPage>>["data"]> = [];
      let from = 0;

      while (true) {
        const { data, error } = await queryPage(from);
        if (error) throw error;
        const page = data ?? [];
        rows.push(...page);
        if (page.length < pageSize) break;
        from += pageSize;
      }

      return groupSharedDeviceSignals(rows);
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
        <TabsList className="flex h-auto flex-wrap justify-start gap-1 rounded-2xl p-1">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="books">
            Books{pendingBooks.data?.length ? ` (${pendingBooks.data.length})` : ""}
          </TabsTrigger>
          <TabsTrigger value="money">Money</TabsTrigger>
          <TabsTrigger value="users">Users</TabsTrigger>
          <TabsTrigger value="reports">Reports</TabsTrigger>
          <TabsTrigger value="promos">Promos</TabsTrigger>
          <TabsTrigger value="scanner">AI Scanner</TabsTrigger>
        </TabsList>

        <TabsContent value="promos" className="mt-4">
          <PromoCodes isAdmin={isAdmin} />
        </TabsContent>

        <TabsContent value="scanner" className="mt-4">
          <AiScanner isAdmin={isAdmin} />
        </TabsContent>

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
                  <BookReviewDialog
                    book={b}
                    pending={rpc.isPending}
                    onModerate={(status, reason) =>
                      rpc.mutate({
                        fn: "moderate_book",
                        args: { p_book_id: b.id, p_status: status, p_reason: reason },
                      })
                    }
                  />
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
                </div>
              </div>
            ))
          )}
        </TabsContent>

        <TabsContent value="money" className="mt-4 space-y-5">
          <section className="space-y-3">
            <h2 className="font-display text-sm font-bold uppercase tracking-wide text-muted-foreground">
              Recent payments
            </h2>
            <p className="text-xs text-muted-foreground">
              Top-ups are processed automatically by the payment provider and settled on verification. This list is
              read-only.
            </p>
            {!deposits.data?.length ? (
              <p className="text-sm text-muted-foreground">No payments yet.</p>
            ) : (
              deposits.data.map((d) => (
                <div key={d.id} className="space-y-1 rounded-2xl border border-border/60 p-3">
                  <div className="flex items-center justify-between">
                    <p className="font-semibold">{naira(d.amount_kobo)}</p>
                    <span className="text-xs text-muted-foreground">{timeAgo(d.created_at)}</span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    @{d.profiles?.username} · {d.status} · {d.provider} · ref {d.reference}
                  </p>
                  {d.failure_reason ? (
                    <p className="text-xs text-destructive">{d.failure_reason}</p>
                  ) : null}
                </div>
              ))
            )}
          </section>

          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-bold uppercase tracking-wide text-muted-foreground">
                Transaction history
              </h2>
              {isAdmin && !!adminTxns.data?.length && (
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button size="sm" variant="ghost" className="text-destructive">
                      <Trash2 className="mr-1.5 h-3.5 w-3.5" /> Clear all
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Clear all transaction history?</AlertDialogTitle>
                      <AlertDialogDescription>
                        This permanently removes every wallet transaction for every user. Balances and earnings are
                        not affected. This cannot be undone.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancel</AlertDialogCancel>
                      <AlertDialogAction
                        className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                        onClick={() => rpc.mutate({ fn: "admin_clear_transactions", args: {} })}
                      >
                        Clear everything
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              )}
            </div>
            {!adminTxns.data?.length ? (
              <p className="text-sm text-muted-foreground">No transactions yet.</p>
            ) : (
              adminTxns.data.map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between gap-2 rounded-2xl border border-border/60 p-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{t.description || t.type}</p>
                    <p className="text-xs text-muted-foreground">
                      @{t.profiles?.username} · {t.type.replaceAll("_", " ").toLowerCase()} · {timeAgo(t.created_at)}
                    </p>
                  </div>
                  <p className={`text-sm font-bold ${t.amount_kobo >= 0 ? "text-emerald-400" : "text-destructive"}`}>
                    {t.amount_kobo >= 0 ? "+" : "−"}
                    {naira(Math.abs(t.amount_kobo))}
                  </p>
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
          <section className="mt-6 space-y-3">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-semibold">
                <Fingerprint className="h-4 w-4 text-primary" /> Device signals · Fraud review
              </h3>
              <p className="mt-1 text-xs text-muted-foreground">
                Only identifiers shared by multiple accounts appear here. Signals are for review and never automatically restrict accounts.
              </p>
            </div>
            {deviceSignals.isLoading ? (
              <Skeleton className="h-20 w-full" />
            ) : deviceSignals.isError ? (
              <p className="text-xs text-destructive">Device signals could not be loaded.</p>
            ) : deviceSignals.data?.length ? (
              <div className="divide-y divide-border/60 rounded-xl border border-border/60 px-3">
                {deviceSignals.data.map((group) => (
                  <div key={group.deviceHash} className="py-3 text-xs">
                    <p className="font-semibold">Shared device · {group.users.length} accounts</p>
                    <p className="mb-2 text-muted-foreground">Identifier {group.deviceHash.slice(0, 10)}</p>
                    <div className="space-y-2">
                      {group.users.map((signal) => (
                        <div key={signal.user_id} className="flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="truncate font-medium">
                              {signal.profiles?.full_name || signal.profiles?.username || "User"}
                            </p>
                            <p className="truncate text-muted-foreground">@{signal.profiles?.username ?? "unknown"}</p>
                          </div>
                          <span className="shrink-0 text-muted-foreground">Seen {timeAgo(signal.last_seen)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">No shared device identifiers to review.</p>
            )}
          </section>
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
        <div className="fixed inset-x-0 bottom-[calc(6rem+env(safe-area-inset-bottom))] flex justify-center">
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
  const inputValue = (() => {
    try {
      const parsed = JSON.parse(value) as unknown;
      return typeof parsed === "string" ? parsed : value;
    } catch {
      return value;
    }
  })();
  const [v, setV] = useState(inputValue);
  const labels: Record<string, string> = {
    whatsapp_channel_url: "WhatsApp release channel",
    telegram_channel_url: "Telegram release channel",
    support_whatsapp_number: "Customer support WhatsApp number",
  };
  return (
    <div className="space-y-1.5 rounded-2xl border border-border/60 p-3">
      <Label htmlFor={settingKey} className="text-xs">
        {labels[settingKey] ?? settingKey}
      </Label>
      <div className="flex gap-2">
        <Input id={settingKey} value={v} onChange={(e) => setV(e.target.value)} />
        <Button size="sm" onClick={() => onSave(v)} disabled={saving || v === inputValue}>
          Save
        </Button>
      </div>
    </div>
  );
}

function BookReviewDialog({
  book,
  onModerate,
  pending,
}: {
  book: { id: string; title: string; genre: string; is_free: boolean; price_kobo: number; status: string };
  onModerate: (status: "approved" | "rejected", reason: string | null) => void;
  pending: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");

  const detail = useQuery({
    queryKey: ["admin-book-detail", book.id],
    enabled: open,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("books")
        .select(
          "id,title,subtitle,description,cover_url,genre,tags,language,age_rating,license,is_free,price_kobo,status,submitted_at,profiles!books_author_id_fkey(username,full_name)",
        )
        .eq("id", book.id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const chapters = useQuery({
    queryKey: ["admin-book-chapters", book.id],
    enabled: open,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("chapters")
        .select("id,chapter_number,title,content,word_count,is_published")
        .eq("book_id", book.id)
        .order("chapter_number");
      if (error) throw error;
      return data ?? [];
    },
  });

  const b = detail.data;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline" className="flex-1">
          <Eye className="mr-1.5 h-4 w-4" /> View
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-left">{book.title}</DialogTitle>
        </DialogHeader>

        {detail.isLoading ? (
          <Skeleton className="h-32 w-full" />
        ) : b ? (
          <div className="space-y-3 text-sm">
            {b.cover_url && (
              <img src={b.cover_url} alt={`${b.title} cover`} className="h-40 w-28 rounded-xl object-cover" />
            )}
            {b.subtitle && <p className="text-muted-foreground">{b.subtitle}</p>}
            <div className="flex flex-wrap gap-1.5">
              <Badge variant="secondary">{b.genre}</Badge>
              <Badge variant="secondary">{b.language}</Badge>
              <Badge variant="secondary">{b.age_rating}</Badge>
              <Badge variant="secondary">{b.is_free ? "Free" : naira(b.price_kobo)}</Badge>
              <Badge variant="secondary">
                {b.license === "COPYRIGHT_ALLOWED" ? "Copyright allowed" : "All rights reserved"}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              by @{b.profiles?.username} · submitted {b.submitted_at ? timeAgo(b.submitted_at) : "—"}
            </p>
            <p className="whitespace-pre-wrap text-sm">{b.description}</p>
            {!!(b.tags ?? []).length && (
              <p className="text-xs text-muted-foreground">Tags: {(b.tags ?? []).join(", ")}</p>
            )}
          </div>
        ) : null}

        <div className="space-y-2">
          <p className="text-sm font-semibold">
            Chapters{chapters.data?.length ? ` (${chapters.data.length})` : ""}
          </p>
          {chapters.isLoading ? (
            <Skeleton className="h-20 w-full" />
          ) : !chapters.data?.length ? (
            <p className="text-xs text-muted-foreground">No chapters yet.</p>
          ) : (
            chapters.data.map((c) => (
              <details key={c.id} className="rounded-2xl border border-border/60 p-3">
                <summary className="cursor-pointer text-sm font-medium">
                  {c.chapter_number}. {c.title}{" "}
                  <span className="text-xs font-normal text-muted-foreground">
                    · {c.word_count} words{c.is_published ? "" : " · unpublished"}
                  </span>
                </summary>
                <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-muted-foreground">{c.content}</p>
              </details>
            ))
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor={`reason-${book.id}`}>Rejection reason (sent to the author)</Label>
          <Textarea
            id={`reason-${book.id}`}
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Explain what needs fixing…"
          />
          <div className="flex gap-2">
            <Button
              className="flex-1"
              disabled={pending}
              onClick={() => {
                onModerate("approved", null);
                setOpen(false);
              }}
            >
              Approve
            </Button>
            <Button
              variant="destructive"
              className="flex-1"
              disabled={pending}
              onClick={() => {
                if (!reason.trim()) {
                  toast.error("Add a rejection reason first");
                  return;
                }
                onModerate("rejected", reason.trim());
                setOpen(false);
              }}
            >
              Reject
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function PromoCodes({ isAdmin }: { isAdmin: boolean }) {
  const qc = useQueryClient();
  const [form, setForm] = useState({ code: "", amount: "", maxUses: "", expiresAt: "" });

  const codes = useQuery({
    queryKey: ["admin-promos"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("promo_codes")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  const createCode = useMutation({
    mutationFn: async () => {
      const code = form.code.trim().toUpperCase();
      if (!code) throw new Error("Enter a code");
      const amount = toKobo(form.amount);
      if (!amount || amount <= 0) throw new Error("Enter a valid amount");
      const { error } = await supabase.from("promo_codes").insert({
        code,
        amount_kobo: amount,
        max_uses: form.maxUses ? Number(form.maxUses) : 0,
        expires_at: form.expiresAt ? new Date(form.expiresAt).toISOString() : null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Promo code created");
      setForm({ code: "", amount: "", maxUses: "", expiresAt: "" });
      qc.invalidateQueries({ queryKey: ["admin-promos"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const toggleCode = useMutation({
    mutationFn: async ({ id, active }: { id: string; active: boolean }) => {
      const { error } = await supabase.from("promo_codes").update({ active }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-promos"] }),
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="space-y-4">
      {isAdmin && (
        <div className="space-y-2 rounded-2xl border border-border/60 p-3">
          <p className="text-sm font-semibold">New promo code</p>
          <div className="space-y-1.5">
            <Label htmlFor="p-code">Code</Label>
            <Input
              id="p-code"
              value={form.code}
              onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
              placeholder="WELCOME500"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1.5">
              <Label htmlFor="p-amount">Amount (₦)</Label>
              <Input
                id="p-amount"
                inputMode="decimal"
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="p-max">Max users (0 = ∞)</Label>
              <Input
                id="p-max"
                inputMode="numeric"
                value={form.maxUses}
                onChange={(e) => setForm({ ...form, maxUses: e.target.value })}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="p-exp">Expires (optional)</Label>
            <Input
              id="p-exp"
              type="datetime-local"
              value={form.expiresAt}
              onChange={(e) => setForm({ ...form, expiresAt: e.target.value })}
            />
          </div>
          <Button className="w-full" onClick={() => createCode.mutate()} disabled={createCode.isPending}>
            {createCode.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Create code
          </Button>
        </div>
      )}

      {codes.isLoading ? (
        <Skeleton className="h-24 w-full" />
      ) : !codes.data?.length ? (
        <p className="py-8 text-center text-sm text-muted-foreground">No promo codes yet.</p>
      ) : (
        codes.data.map((c) => (
          <div key={c.id} className="space-y-1 rounded-2xl border border-border/60 p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="font-semibold">{c.code}</p>
              <Badge variant={c.active ? "default" : "secondary"}>{c.active ? "Active" : "Disabled"}</Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              {naira(c.amount_kobo)} · {c.uses_count}
              {c.max_uses ? `/${c.max_uses}` : ""} used ·{" "}
              {c.expires_at ? `expires ${new Date(c.expires_at).toLocaleString()}` : "no expiry"}
            </p>
            {isAdmin && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => toggleCode.mutate({ id: c.id, active: !c.active })}
                disabled={toggleCode.isPending}
              >
                {c.active ? "Disable" : "Enable"}
              </Button>
            )}
          </div>
        ))
      )}
    </div>
  );
}
