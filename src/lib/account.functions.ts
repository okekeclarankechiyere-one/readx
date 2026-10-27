import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const deleteMyAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const userId = context.userId;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    // Detach promo codes this user created so the profile delete cannot be blocked.
    const { error: promoError } = await supabaseAdmin
      .from("promo_codes")
      .update({ created_by: null })
      .eq("created_by", userId);
    if (promoError) throw new Error(promoError.message);

    // Deletes auth.users -> cascades to profiles, user_roles and all owned app data.
    const { error } = await supabaseAdmin.auth.admin.deleteUser(userId);
    if (error) throw new Error(error.message);

    return { ok: true };
  });
