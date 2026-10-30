import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDownLeft, ArrowUpRight, Banknote, Plus, Trash2, Wallet as WalletIcon } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/layout/AppShell";
import { RequireAuth } from "@/components/RequireAuth";
import { supabase } from "@/integrations/supabase/client";
import { useSession, useWallet } from "@/hooks/useAuth";
import { naira, timeAgo } from "@/lib/format";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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

export const Route = createFileRoute("/wallet/")({
  head: () => ({
    meta: [
      { title: "Wallet — ReadX" },
      { name: "description", content: "Top up your ReadX wallet, track earnings and withdraw to your bank." },
      { property: "og:title", content: "Wallet — ReadX" },
      { property: "og:description", content: "Balance, earnings, deposits and withdrawals in one place." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: () => (
    <RequireAuth>
      <WalletPage />
    </RequireAuth>
  ),
});

function WalletPage() {
  const { user } = useSession();
  const { data: wallet, isLoading } = useWallet();

  const txns = useQuery({
    queryKey: ["txns", user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("wallet_transactions")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(50);
      if (error) throw error;
      return data ?? [];
    },
  });

  const qc = useQueryClient();
  const clearTxns = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("clear_my_transactions");
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Transaction history cleared");
      qc.invalidateQueries({ queryKey: ["txns", user?.id] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const deposits = useQuery({
    queryKey: ["deposits", user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("deposits")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(10);
      if (error) throw error;
      return data ?? [];
    },
  });

  return (
    <AppShell title="Wallet">
      <div className="glass relative overflow-hidden rounded-3xl p-5">
        <div className="absolute -right-10 -top-10 h-32 w-32 rounded-full bg-primary/20 blur-2xl" />
        <div className="relative">
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <WalletIcon className="h-3.5 w-3.5" /> Available balance
          </p>
          {isLoading ? (
            <Skeleton className="mt-2 h-9 w-40" />
          ) : (
            <p className="font-display gold-text mt-1 text-4xl font-black">{naira(wallet?.balance_kobo)}</p>
          )}
          <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-2xl bg-background/40 p-3">
              <p className="text-muted-foreground">Author earnings</p>
              <p className="mt-0.5 text-sm font-bold">{naira(wallet?.earnings_kobo)}</p>
            </div>
            <div className="rounded-2xl bg-background/40 p-3">
              <p className="text-muted-foreground">Lifetime earned</p>
              <p className="mt-0.5 text-sm font-bold">{naira(wallet?.total_earnings_kobo)}</p>
            </div>
          </div>
          <div className="mt-4 flex gap-2">
            <Link
              to="/wallet/deposit"
              className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-primary py-3 text-sm font-bold text-primary-foreground"
            >
              <Plus className="h-4 w-4" /> Fund wallet
            </Link>
            <Link
              to="/wallet/withdraw"
              className="flex flex-1 items-center justify-center gap-1.5 rounded-full border border-border py-3 text-sm font-bold"
            >
              <Banknote className="h-4 w-4" /> Withdraw
            </Link>
          </div>
        </div>
      </div>

      {!!deposits.data?.length && (
        <section className="mt-6">
          <h2 className="font-display mb-2 text-sm font-bold">Recent deposits</h2>
          <div className="space-y-2">
            {deposits.data.map((d) => (
              <div key={d.id} className="glass flex items-center justify-between rounded-2xl p-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold">{naira(d.amount_kobo)}</p>
                  <p className="truncate text-[0.7rem] text-muted-foreground">
                    {d.reference} · {timeAgo(d.created_at)}
                  </p>
                </div>
                <Badge
                  variant={
                    d.status === "APPROVED" || d.status === "SUCCESSFUL"
                      ? "default"
                      : ["REJECTED", "FAILED", "CANCELLED"].includes(d.status)
                        ? "destructive"
                        : "secondary"
                  }
                >
                  {d.status === "CANCELLED" ? "FAILED" : d.status}
                </Badge>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="mt-6">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="font-display text-sm font-bold">Transactions</h2>
          {!!txns.data?.length && (
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="ghost" size="sm" className="text-destructive">
                  <Trash2 className="mr-1.5 h-3.5 w-3.5" /> Clear all
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Clear your transaction history?</AlertDialogTitle>
                  <AlertDialogDescription>
                    This permanently removes every entry from your transaction history. Your balance, earnings and
                    purchases are not affected.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction
                    className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                    onClick={() => clearTxns.mutate()}
                  >
                    Clear all
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
        </div>
        {txns.isLoading ? (
          <div className="space-y-2">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-16 w-full rounded-2xl" />
            ))}
          </div>
        ) : !txns.data?.length ? (
          <p className="glass rounded-2xl p-6 text-center text-sm text-muted-foreground">
            No transactions yet. Fund your wallet to start reading paid novels.
          </p>
        ) : (
          <div className="space-y-2">
            {txns.data.map((t) => {
              const credit = t.amount_kobo >= 0;
              return (
                <div key={t.id} className="glass flex items-center gap-3 rounded-2xl p-3">
                  <span
                    className={`flex h-9 w-9 items-center justify-center rounded-full ${
                      credit ? "bg-emerald-500/15 text-emerald-400" : "bg-destructive/15 text-destructive"
                    }`}
                  >
                    {credit ? <ArrowDownLeft className="h-4 w-4" /> : <ArrowUpRight className="h-4 w-4" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-1 text-sm font-medium">{t.description || t.type}</p>
                    <p className="text-[0.7rem] text-muted-foreground">
                      {t.type.replaceAll("_", " ").toLowerCase()} · {timeAgo(t.created_at)}
                    </p>
                  </div>
                  <p className={`text-sm font-bold ${credit ? "text-emerald-400" : "text-destructive"}`}>
                    {credit ? "+" : "−"}
                    {naira(Math.abs(t.amount_kobo))}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </AppShell>
  );
}
