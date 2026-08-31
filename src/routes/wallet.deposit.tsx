import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { ArrowLeft, Loader2, ShieldCheck, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { RequireAuth } from "@/components/RequireAuth";
import { supabase } from "@/integrations/supabase/client";
import { useSession } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { naira, toKobo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { createFlutterwaveDeposit } from "@/lib/payments.functions";

export const Route = createFileRoute("/wallet/deposit")({
  head: () => ({
    meta: [
      { title: "Fund your wallet — ReadX" },
      {
        name: "description",
        content: "Top up your ReadX wallet instantly with card, bank transfer or USSD through our secure checkout.",
      },
      { property: "og:title", content: "Fund your wallet — ReadX" },
      { property: "og:description", content: "Instant, secure wallet top-up for ReadX readers." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: () => (
    <RequireAuth>
      <DepositPage />
    </RequireAuth>
  ),
});

const PRESETS = [500, 1000, 2000, 5000, 10000];
const STATUS_LABEL: Record<string, string> = {
  PENDING: "Processing",
  SUCCESSFUL: "Successful",
  APPROVED: "Successful",
  FAILED: "Failed",
  CANCELLED: "Cancelled",
  REJECTED: "Failed",
};

function DepositPage() {
  const { user } = useSession();
  const [amount, setAmount] = useState("2000");
  const startPayment = useServerFn(createFlutterwaveDeposit);

  const minKobo = useQuery({
    queryKey: ["min-deposit"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("platform_settings")
        .select("value")
        .eq("key", "min_deposit_kobo")
        .maybeSingle();
      if (error) throw error;
      return Number(data?.value ?? 10000);
    },
  });

  const history = useQuery({
    queryKey: ["deposits", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("deposits")
        .select("id,reference,amount_kobo,status,created_at")
        .order("created_at", { ascending: false })
        .limit(8);
      if (error) throw error;
      return data ?? [];
    },
  });

  const min = minKobo.data ?? 10000;

  const pay = useMutation({
    mutationFn: async () => {
      const kobo = toKobo(amount);
      if (!Number.isFinite(kobo) || kobo <= 0) throw new Error("Enter a valid amount");
      if (kobo < min) throw new Error(`Minimum top-up is ${naira(min)}`);
      return startPayment({ data: { amountKobo: kobo } });
    },
    onSuccess: (res) => {
      window.location.href = res.checkoutUrl;
    },
    onError: (e: Error) => toast.error(e.message || "Could not start payment"),
  });

  return (
    <div className="min-h-screen bg-background pb-16">
      <header className="sticky top-0 z-40 border-b border-border/60 bg-background/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-lg items-center gap-2 px-4 py-3">
          <Link
            to="/wallet"
            className="rounded-full p-2 text-muted-foreground hover:text-foreground"
            aria-label="Back to wallet"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <h1 className="font-display text-lg font-bold">Add money</h1>
        </div>
      </header>

      <main className="mx-auto max-w-lg space-y-5 px-4 py-5">
        <form
          className="glass space-y-4 rounded-3xl p-5"
          onSubmit={(e) => {
            e.preventDefault();
            pay.mutate();
          }}
        >
          <div className="flex items-center gap-2 text-xs font-semibold text-primary">
            <ShieldCheck className="h-4 w-4" /> Secure checkout · card, transfer &amp; USSD
          </div>

          <div>
            <Label htmlFor="amount">Amount (₦)</Label>
            <Input
              id="amount"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="mt-1.5 text-lg font-bold"
            />
            <p className="mt-1 text-xs text-muted-foreground">Minimum {naira(min)} · Nigerian Naira (NGN)</p>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {PRESETS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setAmount(String(p))}
                className={cn(
                  "rounded-xl border px-3 py-2 text-sm font-bold",
                  toKobo(amount) === p * 100 ? "border-primary text-primary" : "border-border",
                )}
              >
                ₦{p.toLocaleString()}
              </button>
            ))}
          </div>

          <Button type="submit" className="w-full gap-2" disabled={pay.isPending}>
            {pay.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            {pay.isPending ? "Opening checkout…" : `Continue · ${naira(toKobo(amount) || 0)}`}
          </Button>

          <p className="text-center text-xs text-muted-foreground">
            Your wallet is credited automatically the moment your payment is verified. No manual approval needed.
          </p>
        </form>

        {!!history.data?.length && (
          <section className="glass rounded-3xl p-5">
            <h2 className="font-display mb-2 text-sm font-bold">Recent top-ups</h2>
            <ul className="divide-y divide-border/50">
              {history.data.map((d) => (
                <li key={d.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">{naira(d.amount_kobo)}</p>
                    <p className="truncate font-mono text-[0.7rem] text-muted-foreground">{d.reference}</p>
                  </div>
                  <span
                    className={cn(
                      "rounded-full px-2.5 py-1 text-[0.7rem] font-bold",
                      d.status === "SUCCESSFUL" || d.status === "APPROVED"
                        ? "bg-primary/15 text-primary"
                        : d.status === "PENDING"
                          ? "bg-secondary text-muted-foreground"
                          : "bg-destructive/15 text-destructive",
                    )}
                  >
                    {STATUS_LABEL[d.status] ?? d.status}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
    </div>
  );
}
