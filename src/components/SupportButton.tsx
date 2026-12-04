import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useRouterState } from "@tanstack/react-router";
import { Headset } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";

const SUPPORT_PHONE_FALLBACK = "+2348068031149";

function lagosHour() {
  const h = new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: "Africa/Lagos" }).format(
    new Date(),
  );
  return Number(h) % 24;
}

export function SupportButton() {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(false);
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const { data: configuredPhone } = useQuery({
    queryKey: ["platform-setting", "support_whatsapp_number"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("platform_settings")
        .select("value")
        .eq("key", "support_whatsapp_number")
        .maybeSingle();
      if (error) throw error;
      return typeof data?.value === "string" ? data.value : SUPPORT_PHONE_FALLBACK;
    },
  });
  const supportUrl = `https://wa.me/${(configuredPhone ?? SUPPORT_PHONE_FALLBACK).replace(/\D/g, "")}?text=Hello%20ReadX%20support`;

  useEffect(() => {
    if (!open) return;
    const check = () => {
      const h = lagosHour();
      setActive(h >= 9 && h < 21);
    };
    check();
    const t = setInterval(check, 30000);
    return () => clearInterval(t);
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Contact customer support"
        className={cn(
          "fixed right-4 z-50 flex h-12 w-12 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg transition-transform hover:scale-105",
          pathname === "/auth"
            ? "top-[calc(1rem+env(safe-area-inset-top))]"
            : "bottom-[calc(6rem+env(safe-area-inset-bottom))]",
        )}
      >
        <Headset className="h-6 w-6" />
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Headset className="h-5 w-5 text-primary" /> Customer support
            </DialogTitle>
            <DialogDescription>
              Tap continue to contact WhatsApp agent. Active within 9am to 9pm.
            </DialogDescription>
          </DialogHeader>
          {!active && <p className="text-xs text-muted-foreground">Our agents are offline right now. Please come back between 9am and 9pm.</p>}
          <div className="mt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-full border border-border bg-foreground px-5 py-2 text-sm font-semibold text-background"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!active}
              onClick={() => {
                window.open(supportUrl, "_blank", "noopener,noreferrer");
                setOpen(false);
              }}
              className={cn(
                "rounded-full bg-primary px-5 py-2 text-sm font-bold text-primary-foreground",
                !active && "pointer-events-none cursor-not-allowed opacity-40",
              )}
            >
              Continue
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
