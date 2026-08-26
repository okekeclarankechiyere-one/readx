import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ArrowLeft, BadgeCheck, Building2, Check, Copy, Loader2, ShieldCheck, Upload } from "lucide-react";
import { toast } from "sonner";
import { RequireAuth } from "@/components/RequireAuth";
import { supabase } from "@/integrations/supabase/client";
import { useSession } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { naira, toKobo } from "@/lib/format";
import { uploadFile } from "@/lib/storage";

export const Route = createFileRoute("/wallet/deposit")({
  head: () => ({
    meta: [
      { title: "Fund your wallet — ReadX" },
      {
        name: "description",
        content: "Transfer to the ReadX Moniepoint account, upload your receipt and get credited after review.",
      },
      { property: "og:title", content: "Fund your wallet — ReadX" },
      { property: "og:description", content: "Bank transfer top-up with instant reference and receipt upload." },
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

const PRESETS = [1000, 2000, 5000, 10000];

type BankInfo = { bank: string; account_number: string; account_name: string };

function CopyRow({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex items-center justify-between gap-3 border-b border-border/50 py-3 last:border-0">
      <div className="min-w-0">
        <p className="text-[0.7rem] uppercase tracking-wide text-muted-foreground">{label}</p>
        <p className={`truncate text-base font-bold ${mono ? "font-mono tracking-wider" : ""}`}>{value}</p>
      </div>
      <button
        onClick={() => {
          navigator.clipboard.writeText(value);
          setCopied(true);
          toast.success(`${label} copied`);
          setTimeout(() => setCopied(false), 1500);
        }}
        className="flex shrink-0 items-center gap-1 rounded-full bg-primary/12 px-3 py-1.5 text-xs font-bold text-primary"
      >
        {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
        {copied ? "Copied" : "Copy"}
      </button>
    </div>
  );
}

function DepositPage() {
  const { user } = useSession();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [amount, setAmount] = useState("2000");
  const [sender, setSender] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [created, setCreated] = useState<{
    reference: string;
    amount_kobo: number;
    bank_name: string;
    account_number: string;
    account_name: string;
  } | null>(null);

  const bank = useQuery({
    queryKey: ["deposit-account"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("platform_settings")
        .select("value")
        .eq("key", "deposit_account")
        .maybeSingle();
      if (error) throw error;
      return (data?.value ?? null) as BankInfo | null;
    },
  });

  const info: BankInfo = created
    ? { bank: created.bank_name, account_number: created.account_number, account_name: created.account_name }
    : bank.data ?? { bank: "Moniepoint", account_number: "5223350726", account_name: "Okeke Clara" };

  const submit = useMutation({
    mutationFn: async () => {
      const kobo = toKobo(amount);
      if (kobo < 10000) throw new Error("Minimum top-up is ₦100");
      if (!sender.trim()) throw new Error("Enter the name on the account you transferred from");
      let proof: string | undefined;
      if (file && user) proof = await uploadFile("proofs", user.id, file);
      const { data, error } = await supabase.rpc("create_deposit", {
        p_amount_kobo: kobo,
        p_sender_name: sender.trim(),
        ...(proof ? { p_proof_url: proof } : {}),
      });
      if (error) throw error;
      return (Array.isArray(data) ? data[0] : data) as NonNullable<typeof created>;
    },
    onSuccess: (d) => {
      setCreated(d);
      qc.invalidateQueries({ queryKey: ["deposits"] });
      toast.success("Deposit submitted — we'll credit you once verified");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="min-h-screen bg-background pb-16">
      <header className="sticky top-0 z-40 border-b border-border/60 bg-background/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-lg items-center gap-2 px-4 py-3">
          <Link to="/wallet" className="rounded-full p-2 text-muted-foreground hover:text-foreground" aria-label="Back to wallet">
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <h1 className="font-display text-lg font-bold">Fund wallet</h1>
        </div>
      </header>

      <main className="mx-auto max-w-lg space-y-5 px-4 py-5">
        <div className="glass rounded-3xl p-5">
          <div className="flex items-center gap-2 text-xs font-semibold text-primary">
            <ShieldCheck className="h-4 w-4" /> Secure bank transfer
          </div>
          <p className="mt-3 text-sm text-muted-foreground">
            Send{" "}
            <span className="font-bold text-foreground">
              {naira(created?.amount_kobo ?? toKobo(amount))}
            </span>{" "}
            to the account below from your bank app. Your wallet is credited after our team confirms the transfer.
          </p>

          <div className="mt-4 rounded-2xl border border-primary/25 bg-primary/[0.06] p-4">
            <div className="mb-1 flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/15 text-primary">
                <Building2 className="h-4 w-4" />
              </span>
              <p className="text-sm font-bold">{info.bank}</p>
              <BadgeCheck className="ml-auto h-4 w-4 text-primary" />
            </div>
            <CopyRow label="Account number" value={info.account_number} mono />
            <CopyRow label="Account name" value={info.account_name} />
            <CopyRow label="Bank" value={info.bank} />
            {created && <CopyRow label="Reference (put in narration)" value={created.reference} mono />}
          </div>
        </div>

        {created ? (
          <div className="glass space-y-3 rounded-3xl p-5 text-center">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary/15 text-primary">
              <Loader2 className="h-6 w-6 animate-spin" />
            </span>
            <h2 className="font-display text-lg font-bold">Awaiting confirmation</h2>
            <p className="text-sm text-muted-foreground">
              We received your {naira(created.amount_kobo)} deposit request with reference{" "}
              <span className="font-mono text-foreground">{created.reference}</span>. You'll get a notification the
              moment it's approved.
            </p>
            <div className="flex gap-2 pt-1">
              <Button variant="secondary" className="flex-1" onClick={() => setCreated(null)}>
                New deposit
              </Button>
              <Button className="flex-1" onClick={() => navigate({ to: "/wallet" })}>
                Back to wallet
              </Button>
            </div>
          </div>
        ) : (
          <form
            className="glass space-y-4 rounded-3xl p-5"
            onSubmit={(e) => {
              e.preventDefault();
              submit.mutate();
            }}
          >
            <div>
              <Label htmlFor="amount">Amount (₦)</Label>
              <Input
                id="amount"
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="mt-1.5 text-lg font-bold"
              />
              <div className="mt-2 flex flex-wrap gap-2">
                {PRESETS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setAmount(String(p))}
                    className="rounded-full border border-border px-3 py-1.5 text-xs font-semibold hover:border-primary hover:text-primary"
                  >
                    ₦{p.toLocaleString()}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <Label htmlFor="sender">Name on your bank account</Label>
              <Input
                id="sender"
                value={sender}
                onChange={(e) => setSender(e.target.value)}
                placeholder="e.g. Chidi Okonkwo"
                className="mt-1.5"
              />
            </div>

            <div>
              <Label htmlFor="proof">Transfer receipt (optional, speeds up review)</Label>
              <label
                htmlFor="proof"
                className="mt-1.5 flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-border px-3 py-3 text-sm text-muted-foreground"
              >
                <Upload className="h-4 w-4" />
                {file ? file.name : "Upload screenshot or PDF"}
              </label>
              <input
                id="proof"
                type="file"
                accept="image/*,application/pdf"
                className="hidden"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
            </div>

            <Button type="submit" className="w-full" disabled={submit.isPending}>
              {submit.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              I have sent {naira(toKobo(amount))}
            </Button>
            <p className="text-center text-[0.7rem] text-muted-foreground">
              Deposits are reviewed manually, usually within minutes during working hours.
            </p>
          </form>
        )}
      </main>
    </div>
  );
}
