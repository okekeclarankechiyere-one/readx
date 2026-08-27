import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ArrowLeft, Banknote, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { RequireAuth } from "@/components/RequireAuth";
import { supabase } from "@/integrations/supabase/client";
import { useSession, useWallet } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { naira, timeAgo, toKobo } from "@/lib/format";

export const Route = createFileRoute("/wallet/withdraw")({
  head: () => ({
    meta: [
      { title: "Withdraw earnings — ReadX" },
      {
        name: "description",
        content: "Cash out your ReadX author earnings to any Nigerian bank account after a quick review.",
      },
      { property: "og:title", content: "Withdraw earnings — ReadX" },
      { property: "og:description", content: "Request a payout of your ReadX earnings to your bank." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: () => (
    <RequireAuth>
      <WithdrawPage />
    </RequireAuth>
  ),
});

function WithdrawPage() {
  const { user } = useSession();
  const qc = useQueryClient();
  const { data: wallet } = useWallet();
  const [amount, setAmount] = useState("");
  const [bank, setBank] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [accountName, setAccountName] = useState("");

  const minSetting = useQuery({
    queryKey: ["settings", "min_withdrawal_kobo"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("platform_settings")
        .select("value")
        .eq("key", "min_withdrawal_kobo")
        .maybeSingle();
      if (error) throw error;
      return Number(data?.value ?? 100000);
    },
  });

  const history = useQuery({
    queryKey: ["withdrawals", user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("withdrawals")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(20);
      if (error) throw error;
      return data ?? [];
    },
  });

  const min = minSetting.data ?? 100000;
  const available = wallet?.earnings_kobo ?? 0;

  const submit = useMutation({
    mutationFn: async () => {
      const kobo = toKobo(amount);
      if (kobo < min) throw new Error(`Minimum withdrawal is ${naira(min)}`);
      if (kobo > available) throw new Error("Amount exceeds your available earnings");
      const { error } = await supabase.rpc("request_withdrawal", {
        p_amount_kobo: kobo,
        p_bank: bank.trim(),
        p_account_number: accountNumber.trim(),
        p_account_name: accountName.trim(),
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Withdrawal requested — we'll review it shortly");
      setAmount("");
      qc.invalidateQueries();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="min-h-screen bg-background pb-16">
      <header className="sticky top-0 z-40 border-b border-border/60 bg-background/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-lg items-center gap-3 px-4 py-3">
          <Link to="/wallet" className="rounded-full p-1.5 text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <h1 className="font-display text-lg font-bold">Withdraw</h1>
        </div>
      </header>

      <main className="mx-auto max-w-lg px-4 py-4">
        <div className="glass rounded-3xl p-5">
          <p className="text-xs text-muted-foreground">Available to withdraw</p>
          <p className="font-display gold-text mt-1 text-3xl font-black">{naira(available)}</p>
          <p className="mt-1 text-[0.7rem] text-muted-foreground">Minimum payout {naira(min)}</p>
        </div>

        <form
          className="mt-5 space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            submit.mutate();
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="wd-amount">Amount (₦)</Label>
            <Input
              id="wd-amount"
              inputMode="decimal"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="5000"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="wd-bank">Bank name</Label>
            <Input id="wd-bank" required value={bank} onChange={(e) => setBank(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="wd-num">Account number</Label>
            <Input
              id="wd-num"
              inputMode="numeric"
              minLength={10}
              maxLength={10}
              required
              value={accountNumber}
              onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, ""))}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="wd-name">Account name</Label>
            <Input id="wd-name" required value={accountName} onChange={(e) => setAccountName(e.target.value)} />
          </div>
          <Button type="submit" className="w-full" disabled={submit.isPending}>
            {submit.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Banknote className="mr-2 h-4 w-4" />}
            Request withdrawal
          </Button>
        </form>

        <section className="mt-7">
          <h2 className="font-display mb-2 text-sm font-bold">Payout history</h2>
          {!history.data?.length ? (
            <p className="glass rounded-2xl p-6 text-center text-sm text-muted-foreground">No withdrawals yet.</p>
          ) : (
            <div className="space-y-2">
              {history.data.map((w) => (
                <div key={w.id} className="glass flex items-center justify-between gap-3 rounded-2xl p-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">{naira(w.amount_kobo)}</p>
                    <p className="truncate text-[0.7rem] text-muted-foreground">
                      {w.bank_name} · {w.account_number} · {timeAgo(w.created_at)}
                    </p>
                  </div>
                  <Badge
                    variant={
                      w.status === "COMPLETED" ? "default" : w.status === "REJECTED" ? "destructive" : "secondary"
                    }
                  >
                    {w.status}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
