import { createFileRoute } from "@tanstack/react-router";

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export const Route = createFileRoute("/api/public/flutterwave-webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const expected = process.env["FLW_SECRET_HASH"];
        const signature = request.headers.get("verif-hash") ?? "";
        if (!expected || !signature || !safeEqual(signature, expected)) {
          return new Response("Invalid signature", { status: 401 });
        }

        let payload: Record<string, unknown>;
        try {
          payload = (await request.json()) as Record<string, unknown>;
        } catch {
          return new Response("Invalid payload", { status: 400 });
        }

        const body = (payload["data"] as Record<string, unknown>) ?? payload;
        const reference = (body["tx_ref"] as string) ?? (body["txRef"] as string) ?? null;
        const transactionId = body["id"] === undefined || body["id"] === null ? null : String(body["id"]);
        if (!reference && !transactionId) return new Response("ok");

        try {
          const { verifyById, verifyByReference, settle } = await import("@/lib/flutterwave.server");
          // Never trust the webhook body — always re-verify with Flutterwave.
          const verified = transactionId
            ? await verifyById(transactionId)
            : await verifyByReference(reference!);
          if (!verified) return new Response("ok");

          const ref = verified.txRef ?? reference;
          if (!ref) return new Response("ok");
          if (verified.status === "pending") return new Response("ok");

          await settle({ reference: ref, verified });
        } catch (e) {
          console.error("[flutterwave webhook] processing failed", (e as Error).message);
          return new Response("error", { status: 500 });
        }

        return new Response("ok");
      },
    },
  },
});
