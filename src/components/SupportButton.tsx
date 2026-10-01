import { useEffect, useState } from "react";
import { Headset } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

const WA_URL = "https://wa.me/2348068031149?text=Hello%20ReadX%20support";

function lagosHour() {
  const h = new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: "Africa/Lagos" }).format(
    new Date(),
  );
  return Number(h) % 24;
}

export function SupportButton() {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(false);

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
        className="fixed bottom-24 right-4 z-50 flex h-12 w-12 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg transition-transform hover:scale-105"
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
                window.open(WA_URL, "_blank", "noopener,noreferrer");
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
