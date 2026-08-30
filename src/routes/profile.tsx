import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import {
  Check,
  Copy,
  Feather,
  LogOut,
  Shield,
  Sparkles,
  UserRound,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/layout/AppShell";
import { RequireAuth } from "@/components/RequireAuth";
import { supabase } from "@/integrations/supabase/client";
import { useIsStaff, useProfile, useSession, useWallet } from "@/hooks/useAuth";
import { naira, timeAgo } from "@/lib/format";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export const Route = createFileRoute("/profile")({
  head: () => ({
    meta: [
      { title: "Your profile — ReadX" },
      {
        name: "description",
        content: "Manage your ReadX account, referral rewards, author status and reading preferences.",
      },
      { property: "og:title", content: "Your profile — ReadX" },
      { property: "og:description", content: "Account, referrals and author tools on ReadX." },
      { property: "og:type", content: "profile" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: () => (
    <RequireAuth>
      <ProfilePage />
    </RequireAuth>
  ),
});

function ProfilePage() {
  const { user } = useSession();
  const { data: profile, isLoading } = useProfile();
  const { data: wallet } = useWallet();
  const { isStaff, roles } = useIsStaff();
  const qc = useQueryClient();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [bio, setBio] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!profile) return;
    setFullName(profile.full_name ?? "");
    setUsername(profile.username ?? "");
    setBio(profile.bio ?? "");
  }, [profile]);

  const referrals = useQuery({
    queryKey: ["referrals", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("referrals")
        .select("id,qualified,reward_kobo,reward_paid,created_at")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  const save = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from("profiles")
        .update({ full_name: fullName.trim(), username: username.trim().toLowerCase(), bio: bio.trim() })
        .eq("id", user!.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Profile updated");
      qc.invalidateQueries({ queryKey: ["profile"] });
    },
    onError: (e: Error) =>
      toast.error(e.message.includes("duplicate") ? "That username is taken" : e.message),
  });

  const becomeAuthor = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("become_author");
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("You're an author now — welcome to the Studio");
      qc.invalidateQueries();
      navigate({ to: "/studio" });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const referralLink =
    typeof window !== "undefined" && profile
      ? `${window.location.origin}/auth?ref=${profile.referral_code}`
      : "";

  const qualified = referrals.data?.filter((r) => r.qualified).length ?? 0;
  const earnedFromReferrals = (referrals.data ?? []).reduce(
    (sum, r) => sum + (r.reward_paid ? r.reward_kobo : 0),
    0,
  );

  return (
    <AppShell title="Profile">
      {isLoading ? (
        <Skeleton className="h-28 w-full rounded-3xl" />
      ) : (
        <section className="glass relative overflow-hidden rounded-3xl p-5">
          <div className="absolute -left-8 -top-8 h-28 w-28 rounded-full bg-primary/20 blur-2xl" />
          <div className="relative flex items-center gap-4">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-primary/15 text-primary">
              <UserRound className="h-8 w-8" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display truncate text-lg font-black">
                {profile?.full_name || profile?.username}
              </h2>
              <p className="truncate text-xs text-muted-foreground">@{profile?.username}</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {profile?.is_author && <Badge>Author</Badge>}
                {roles.map((r) => (
                  <Badge key={r} variant="secondary">
                    {r.replace("_", " ")}
                  </Badge>
                ))}
                <Badge variant="outline">Joined {timeAgo(profile?.created_at)}</Badge>
              </div>
            </div>
          </div>
          <div className="relative mt-4 grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-2xl bg-background/40 p-3">
              <p className="text-muted-foreground">Wallet</p>
              <p className="mt-0.5 text-sm font-bold">{naira(wallet?.balance_kobo)}</p>
            </div>
            <div className="rounded-2xl bg-background/40 p-3">
              <p className="text-muted-foreground">Earnings</p>
              <p className="mt-0.5 text-sm font-bold">{naira(wallet?.earnings_kobo)}</p>
            </div>
          </div>
        </section>
      )}

      <section className="mt-4 grid gap-2">
        {profile?.is_author ? (
          <Link
            to="/studio"
            className="glass flex items-center gap-3 rounded-2xl p-4 text-sm font-semibold"
          >
            <Feather className="h-4 w-4 text-primary" /> Author Studio
          </Link>
        ) : (
          <button
            onClick={() => becomeAuthor.mutate()}
            disabled={becomeAuthor.isPending}
            className="glass flex items-center gap-3 rounded-2xl p-4 text-left text-sm font-semibold disabled:opacity-60"
          >
            <Sparkles className="h-4 w-4 text-primary" />
            <span>
              Become an author
              <span className="block text-[0.7rem] font-normal text-muted-foreground">
                Publish novels and earn from every sale
              </span>
            </span>
          </button>
        )}
        <Link
          to="/onboarding"
          className="glass flex items-center gap-3 rounded-2xl p-4 text-sm font-semibold"
        >
          <Sparkles className="h-4 w-4 text-primary" />
          <span>
            Reading preferences
            <span className="block text-[0.7rem] font-normal text-muted-foreground">
              Update the genres we recommend to you
            </span>
          </span>
        </Link>
        {isStaff && (
          <Link
            to="/admin"
            className="glass flex items-center gap-3 rounded-2xl p-4 text-sm font-semibold"
          >
            <Shield className="h-4 w-4 text-primary" /> Admin panel
          </Link>
        )}
      </section>

      <section className="glass mt-4 rounded-3xl p-5">
        <h3 className="font-display flex items-center gap-2 text-sm font-bold">
          <Users className="h-4 w-4 text-primary" /> Referrals
        </h3>
        <p className="mt-1 text-xs text-muted-foreground">
          Share your code. When a friend joins and funds their wallet, you both benefit.
        </p>
        <div className="mt-3 flex items-center gap-2">
          <code className="flex-1 truncate rounded-xl bg-background/50 px-3 py-2.5 text-sm font-bold tracking-wider">
            {profile?.referral_code ?? "—"}
          </code>
          <Button
            type="button"
            variant="secondary"
            size="icon"
            aria-label="Copy referral link"
            onClick={async () => {
              await navigator.clipboard.writeText(referralLink);
              setCopied(true);
              toast.success("Referral link copied");
              setTimeout(() => setCopied(false), 2000);
            }}
          >
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
          </Button>
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
          <div className="rounded-2xl bg-background/40 p-3">
            <p className="text-sm font-bold">{referrals.data?.length ?? 0}</p>
            <p className="text-muted-foreground">Invited</p>
          </div>
          <div className="rounded-2xl bg-background/40 p-3">
            <p className="text-sm font-bold">{qualified}</p>
            <p className="text-muted-foreground">Qualified</p>
          </div>
          <div className="rounded-2xl bg-background/40 p-3">
            <p className="text-sm font-bold">{naira(earnedFromReferrals)}</p>
            <p className="text-muted-foreground">Earned</p>
          </div>
        </div>
      </section>

      <section className="glass mt-4 rounded-3xl p-5">
        <h3 className="font-display text-sm font-bold">Account details</h3>
        <div className="mt-3 space-y-3">
          <div>
            <Label htmlFor="full_name">Full name</Label>
            <Input
              id="full_name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="mt-1"
            />
          </div>
          <div>
            <Label htmlFor="username">Username</Label>
            <Input
              id="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="mt-1"
            />
          </div>
          <div>
            <Label htmlFor="bio">Bio</Label>
            <Textarea
              id="bio"
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Tell readers about yourself"
              className="mt-1"
            />
          </div>
          <Button
            className="w-full"
            disabled={save.isPending || !username.trim()}
            onClick={() => save.mutate()}
          >
            {save.isPending ? "Saving…" : "Save changes"}
          </Button>
        </div>
      </section>

      <Button
        variant="ghost"
        className="mt-4 w-full text-destructive"
        onClick={async () => {
          await supabase.auth.signOut();
          navigate({ to: "/auth" });
        }}
      >
        <LogOut className="mr-2 h-4 w-4" /> Sign out
      </Button>
    </AppShell>
  );
}
