import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { RequireAuth } from "@/components/RequireAuth";
import { Button } from "@/components/ui/button";
import { getDepositStatus } from "@/lib/payments.functions";
import { naira } from "@/lib/format";

type Search = { tx_ref: string; status: string };

export const Route = createFileRoute("/payment/callback")({
  validateSearch: (search: Record<string, unknown>): Search => ({
    tx_ref: typeof search["tx_ref"] === "string" ? search["tx_ref"] : "",
    status: typeof search["status"] === "string" ? search["status"] : "",
  }),
  head: () => ({
    meta: [
      { title: "Verifying payment — ReadX" },
      { name: "description", content: "We are confirming your ReadX wallet top-up with the payment provider." },
      { property: "og:title", content: "Verifying payment — ReadX" },
      { property: "og:description", content: "Confirming your ReadX wallet top-up." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => (
    <RequireAuth>
      <CallbackPage />
    </RequireAuth>
  ),
});

function CallbackPage() {
  const { tx_ref: reference, status: redirectStatus } = Route.useSearch();
  const navigate = useNavigate();
  const fetchStatus = useServerFn(getDepositStatus);

  const status = useQuery({
    queryKey: ["payment-status", reference],
    enabled: !!reference,
    refetchInterval: (q) => (q.state.data?.status === "PENDING" ? 4000 : false),
    queryFn: () => fetchStatus({ data: { reference: reference!, redirectStatus } }),
  });

  const raw = status.data?.status ?? (status.isError ? "FAILED" : "PENDING");
  const state = raw === "CANCELLED" ? "FAILED" : raw;

  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-4 px-6 text-center">
      {!reference || state === "PENDING" ? (
        <>
          <Loader2 className="h-10 w-10 animate-spin text-primary" />
          <h1 className="font-display text-xl font-bold">Verifying payment…</h1>
          <p className="text-sm text-muted-foreground">
            We're waiting for the payment provider to confirm your transfer. This page updates automatically.
          </p>
          <Button variant="secondary" onClick={() => navigate({ to: "/wallet" })}>
            Back to wallet
          </Button>
        </>
      ) : state === "SUCCESSFUL" || state === "APPROVED" ? (
        <>
          <CheckCircle2 className="h-12 w-12 text-primary" />
          <h1 className="font-display text-xl font-bold">Payment successful</h1>
          <p className="text-sm text-muted-foreground">
            Your ReadX wallet has been credited with{" "}
            <span className="font-bold text-foreground">{naira(status.data?.amountKobo ?? 0)}</span>.
          </p>
          <div className="flex w-full gap-2 pt-1">
            <Button className="flex-1" onClick={() => navigate({ to: "/wallet" })}>
              Continue to ReadX
            </Button>
          </div>
        </>
      ) : (
        <>
          <XCircle className="h-12 w-12 text-destructive" />
          <h1 className="font-display text-xl font-bold">
            Payment failed
          </h1>
          <p className="text-sm text-muted-foreground">
            Your payment was not completed. Your wallet has <span className="font-semibold">not</span> been credited.
            {status.data?.failureReason ? ` (${status.data.failureReason})` : ""}
          </p>
          <div className="flex w-full gap-2 pt-1">
            <Button asChild variant="secondary" className="flex-1">
              <Link to="/wallet">Back to wallet</Link>
            </Button>
            <Button asChild className="flex-1">
              <Link to="/wallet/deposit">Try again</Link>
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
