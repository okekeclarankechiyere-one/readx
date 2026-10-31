import { useQuery } from "@tanstack/react-query";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { LogOut, ShieldAlert, Wrench } from "lucide-react";
import type { ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useProfile, useRoles, useSession } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";

export function useMaintenanceMode() {
  return useQuery({
    queryKey: ["platform-flag", "maintenance_mode"],
    refetchInterval: 30000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("platform_settings")
        .select("value")
        .eq("key", "maintenance_mode")
        .maybeSingle();
      if (error) throw error;
      return data?.value === true;
    },
  });
}

function GateScreen({
  icon,
  title,
  body,
  action,
}: {
  icon: ReactNode;
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden px-6">
      <div className="pointer-events-none absolute -top-32 left-1/2 h-72 w-72 -translate-x-1/2 rounded-full bg-primary/20 blur-3xl" />
      <div className="relative max-w-sm text-center">
        <span className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-3xl bg-primary/15">
          {icon}
        </span>
        <h1 className="font-display gold-text text-3xl font-black">{title}</h1>
        <p className="mt-3 text-sm text-muted-foreground">{body}</p>
        {action && <div className="mt-6 flex justify-center">{action}</div>}
      </div>
    </div>
  );
}

function MaintenanceScreen({ signedIn }: { signedIn: boolean }) {
  const navigate = useNavigate();
  return (
    <GateScreen
      icon={<Wrench className="h-7 w-7 text-primary" />}
      title="Under maintenance"
      body="ReadX is being improved right now. We'll be back shortly — please check again in a little while."
      action={
        signedIn ? (
          <Button
            variant="secondary"
            onClick={async () => {
              await supabase.auth.signOut();
              navigate({ to: "/auth" });
            }}
          >
            <LogOut className="mr-2 h-4 w-4" /> Sign out
          </Button>
        ) : undefined
      }
    />
  );
}

function SuspendedScreen() {
  const navigate = useNavigate();
  return (
    <GateScreen
      icon={<ShieldAlert className="h-7 w-7 text-destructive" />}
      title="Account suspended"
      body="This account has been suspended for violating our rules. If you believe this is a mistake, contact support."
      action={
        <Button
          variant="secondary"
          onClick={async () => {
            await supabase.auth.signOut();
            navigate({ to: "/auth" });
          }}
        >
          <LogOut className="mr-2 h-4 w-4" /> Sign out
        </Button>
      }
    />
  );
}

export function PlatformGate({ children }: { children: ReactNode }) {
  const { user } = useSession();
  const { data: profile } = useProfile();
  const roles = useRoles();
  const { data: maintenanceOn } = useMaintenanceMode();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  const isStaff = !!roles.data?.some(
    (r) => r === "admin" || r === "super_admin" || r === "moderator",
  );

  // Suspension blocks the account everywhere, including during maintenance.
  if (user && profile?.suspended) return <SuspendedScreen />;

  // Maintenance locks the app for everyone except staff; the sign-in page stays
  // reachable so staff can sign in and be recognised.
  if (maintenanceOn && !pathname.startsWith("/auth")) {
    if (!user) return <MaintenanceScreen signedIn={false} />;
    if (!roles.isLoading && !isStaff) return <MaintenanceScreen signedIn />;

  }

  return <>{children}</>;
}
