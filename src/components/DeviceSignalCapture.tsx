import { useEffect } from "react";
import { useSession } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { hashInstallToken } from "@/lib/device-signal";

const INSTALL_TOKEN_KEY = "readx_install_token";

export function DeviceSignalCapture() {
  const { user, loading } = useSession();

  useEffect(() => {
    if (loading || !user) return;
    let cancelled = false;

    const recordSignal = async () => {
      try {
        let token = window.localStorage.getItem(INSTALL_TOKEN_KEY);
        if (!token) {
          token = window.crypto.randomUUID();
          window.localStorage.setItem(INSTALL_TOKEN_KEY, token);
        }
        const deviceHash = await hashInstallToken(token);
        if (cancelled) return;
        await supabase.from("device_signals").upsert(
          { user_id: user.id, device_hash: deviceHash, last_seen: new Date().toISOString() },
          { onConflict: "user_id,device_hash" },
        );
      } catch {
        // If local storage or secure browser hashing is unavailable, skip capture without blocking the app.
      }
    };

    void recordSignal();
    return () => {
      cancelled = true;
    };
  }, [loading, user]);

  return null;
}