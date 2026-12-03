import { Link } from "@tanstack/react-router";
import { Bell, Feather, Search, Shield } from "lucide-react";
import type { ReactNode } from "react";
import { BottomNav } from "@/components/layout/BottomNav";
import { useIsStaff, useProfile, useUnreadCount } from "@/hooks/useAuth";
import { cn } from "@/lib/utils";

export function AppShell({
  children,
  title,
  showHeader = true,
  className,
}: {
  children: ReactNode;
  title?: string;
  showHeader?: boolean;
  className?: string;
}) {
  const { data: profile } = useProfile();
  const { data: unread } = useUnreadCount();
  const { isStaff } = useIsStaff();

  return (
    <div className="min-h-screen bg-background pb-[calc(6rem+env(safe-area-inset-bottom))]">
      {showHeader && (
        <header className="sticky top-[env(safe-area-inset-top)] z-40 border-b border-border/60 bg-background/85 backdrop-blur-xl">
          <div className="mx-auto flex max-w-lg items-center justify-between gap-3 px-4 py-3">
            {title ? (
              <h1 className="font-display truncate text-lg font-bold">{title}</h1>
            ) : (
              <Link to="/" className="font-display gold-text text-xl font-black tracking-tight">
                ReadX
              </Link>
            )}
            <div className="flex items-center gap-1">
              <Link
                to="/explore"
                className="rounded-full p-2 text-muted-foreground transition-colors hover:text-foreground"
                aria-label="Search books"
              >
                <Search className="h-5 w-5" />
              </Link>
              {profile?.is_author && (
                <Link
                  to="/studio"
                  className="rounded-full p-2 text-muted-foreground transition-colors hover:text-foreground"
                  aria-label="Author studio"
                >
                  <Feather className="h-5 w-5" />
                </Link>
              )}
              {isStaff && (
                <Link
                  to="/admin"
                  className="rounded-full p-2 text-muted-foreground transition-colors hover:text-foreground"
                  aria-label="Admin panel"
                >
                  <Shield className="h-5 w-5" />
                </Link>
              )}
              <Link
                to="/notifications"
                className="relative rounded-full p-2 text-muted-foreground transition-colors hover:text-foreground"
                aria-label="Notifications"
              >
                <Bell className="h-5 w-5" />
                {!!unread && (
                  <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[0.6rem] font-bold text-primary-foreground">
                    {unread > 9 ? "9+" : unread}
                  </span>
                )}
              </Link>
            </div>
          </div>
        </header>
      )}
      <main className={cn("mx-auto max-w-lg px-4 py-4", className)}>{children}</main>
      <BottomNav />
    </div>
  );
}
