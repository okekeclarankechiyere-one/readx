// Server-only Flutterwave (v3 Standard) helpers. Never import from client code.

const BASE = "https://api.flutterwave.com/v3";

function secretKey(): string {
  const key = process.env["FLW_SECRET_KEY"];
  if (!key) throw new Error("PAYMENTS_NOT_CONFIGURED");
  return key;
}

type FlwVerified = {
  status: "successful" | "failed" | "cancelled" | "pending";
  amountKobo: number | null;
  currency: string | null;
  txRef: string | null;
  transactionId: string | null;
  failureReason: string | null;
};

function normalise(tx: Record<string, unknown> | null | undefined): FlwVerified {
  const raw = String((tx?.["status"] as string) ?? "pending").toLowerCase();
  const status: FlwVerified["status"] =
    raw === "successful"
      ? "successful"
      : raw === "cancelled"
        ? "cancelled"
        : raw === "failed" || raw === "error"
          ? "failed"
          : "pending";
  const amount = typeof tx?.["amount"] === "number" ? (tx["amount"] as number) : null;
  return {
    status,
    amountKobo: amount === null ? null : Math.round(amount * 100),
    currency: (tx?.["currency"] as string) ?? null,
    txRef: (tx?.["tx_ref"] as string) ?? null,
    transactionId: tx?.["id"] === undefined || tx?.["id"] === null ? null : String(tx["id"]),
    failureReason: (tx?.["processor_response"] as string) ?? null,
  };
}

export async function createCheckout(input: {
  reference: string;
  amountKobo: number;
  email: string;
  name?: string | null;
  userId: string;
  redirectUrl: string;
}): Promise<string> {
  const res = await fetch(`${BASE}/payments`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secretKey()}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      tx_ref: input.reference,
      amount: (input.amountKobo / 100).toFixed(2),
      currency: "NGN",
      redirect_url: input.redirectUrl,
      customer: { email: input.email, name: input.name ?? undefined },
      customizations: { title: "ReadX wallet top-up", description: "Fund your ReadX wallet" },
      meta: { user_id: input.userId, payment_type: "wallet_deposit", app: "ReadX" },
    }),
  });
  const json = (await res.json()) as { status?: string; message?: string; data?: { link?: string } };
  if (!res.ok || json.status !== "success" || !json.data?.link) {
    console.error("[flutterwave] checkout creation failed", json.message ?? res.status);
    throw new Error("CHECKOUT_FAILED");
  }
  return json.data.link;
}

export async function verifyById(transactionId: string): Promise<FlwVerified> {
  const res = await fetch(`${BASE}/transactions/${encodeURIComponent(transactionId)}/verify`, {
    headers: { Authorization: `Bearer ${secretKey()}` },
  });
  const json = (await res.json()) as { data?: Record<string, unknown> };
  return normalise(json.data);
}

export async function verifyByReference(reference: string): Promise<FlwVerified | null> {
  const res = await fetch(
    `${BASE}/transactions/verify_by_reference?tx_ref=${encodeURIComponent(reference)}`,
    { headers: { Authorization: `Bearer ${secretKey()}` } },
  );
  if (res.status === 404) return null;
  const json = (await res.json()) as { status?: string; data?: Record<string, unknown> };
  if (!json.data) return null;
  return normalise(json.data);
}

/** Verified settlement through the service-role RPC. Idempotent in the database. */
export async function settle(args: {
  reference: string;
  verified: FlwVerified;
}): Promise<{ status: string }> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const rpcArgs: {
    p_reference: string;
    p_status: string;
    p_currency: string;
    p_provider_txn_id?: string;
    p_amount_kobo?: number;
    p_failure_reason?: string;
  } = {
    p_reference: args.reference,
    p_status: args.verified.status,
    p_currency: args.verified.currency ?? "NGN",
  };
  if (args.verified.transactionId !== null) rpcArgs.p_provider_txn_id = args.verified.transactionId;
  if (args.verified.amountKobo !== null) rpcArgs.p_amount_kobo = args.verified.amountKobo;
  if (args.verified.failureReason !== null) rpcArgs.p_failure_reason = args.verified.failureReason;
  const { data, error } = await supabaseAdmin.rpc("flw_settle_deposit", rpcArgs);
  if (error) {
    console.error("[flutterwave] settlement failed", error.message);
    throw new Error("SETTLEMENT_FAILED");
  }
  const result = (data ?? {}) as { status?: string };
  return { status: result.status ?? args.verified.status.toUpperCase() };
}
