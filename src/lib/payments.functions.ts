import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

function originFrom(request: Request): string {
  const env = process.env["PUBLIC_SITE_URL"];
  if (env) return env.replace(/\/$/, "");
  return new URL(request.url).origin;
}

export const createFlutterwaveDeposit = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { amountKobo: number }) => {
    const amountKobo = Math.round(Number(input?.amountKobo));
    if (!Number.isFinite(amountKobo) || amountKobo <= 0) throw new Error("Enter a valid amount");
    if (amountKobo > 500_000_000) throw new Error("Amount is too large");
    return { amountKobo };
  })
  .handler(async ({ data, context }) => {
    const { supabase, userId, claims } = context;

    const { data: deposit, error } = await supabase.rpc("create_flw_deposit", {
      p_amount_kobo: data.amountKobo,
    });
    if (error) {
      if (error.message.includes("AMOUNT_TOO_SMALL")) throw new Error("Amount is below the minimum top-up");
      if (error.message.includes("TOO_MANY_PENDING")) throw new Error("You have too many pending payments");
      throw new Error("Could not start payment");
    }
    const row = (Array.isArray(deposit) ? deposit[0] : deposit) as {
      reference: string;
      amount_kobo: number;
    };

    const email = (claims as { email?: string }).email;
    if (!email) throw new Error("Your account has no email address");

    const { data: profile } = await supabase.from("profiles").select("full_name").eq("id", userId).maybeSingle();

    const { createCheckout } = await import("@/lib/flutterwave.server");
    const origin = originFrom(getRequest());
    const link = await createCheckout({
      reference: row.reference,
      amountKobo: row.amount_kobo,
      email,
      name: profile?.full_name ?? null,
      userId,
      redirectUrl: `${origin}/payment/callback`,
    });

    return { reference: row.reference, amountKobo: row.amount_kobo, checkoutUrl: link };
  });

export const getDepositStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { reference: string; redirectStatus?: string }) => {
    const reference = String(input?.reference ?? "").trim();
    if (!reference || reference.length > 128) throw new Error("Invalid reference");
    const redirectStatus = String(input?.redirectStatus ?? "").toLowerCase().slice(0, 32);
    return { reference, redirectStatus };
  })
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    const read = async () =>
      supabase
        .from("deposits")
        .select("reference,amount_kobo,currency,status,failure_reason,created_at,completed_at")
        .eq("reference", data.reference)
        .eq("user_id", userId)
        .maybeSingle();

    let { data: row } = await read();
    if (!row) throw new Error("Payment not found");

    if (row.status === "PENDING") {
      try {
        const { verifyByReference, settle } = await import("@/lib/flutterwave.server");
        const verified = await verifyByReference(data.reference);
        const ageMs = Date.now() - new Date(row.created_at).getTime();
        if (verified && verified.status !== "pending") {
          await settle({ reference: data.reference, verified });
          ({ data: row } = await read());
        } else if (
          !verified &&
          (data.redirectStatus === "cancelled" || data.redirectStatus === "failed" || ageMs > 30 * 60 * 1000)
        ) {
          // No transaction exists at the provider: the checkout was abandoned or cancelled.
          await settle({
            reference: data.reference,
            verified: {
              status: "failed",
              amountKobo: null,
              currency: row.currency,
              txRef: data.reference,
              transactionId: null,
              failureReason: data.redirectStatus === "cancelled" ? "Cancelled by user" : "Payment not completed",
            },
          });
          ({ data: row } = await read());
        }
      } catch (e) {
        console.error("[payments] status verification failed", (e as Error).message);
      }
    }

    return {
      reference: row?.reference ?? data.reference,
      amountKobo: row?.amount_kobo ?? 0,
      currency: row?.currency ?? "NGN",
      status: row?.status ?? "PENDING",
      failureReason: row?.failure_reason ?? null,
    };
  });
