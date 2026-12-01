import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import {
  Check,
  Copy,
  ArrowUpRight,
  Feather,
  Loader2,
  LogOut,
  MessageCircle,
  Pencil,
  Share2,
  Shield,
  Send,
  Sparkles,
  Trash2,
  UserRound,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/layout/AppShell";
import { RequireAuth } from "@/components/RequireAuth";
import { UserAvatar } from "@/components/UserAvatar";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { supabase } from "@/integrations/supabase/client";
import { useIsStaff, useProfile, useSession, useWallet } from "@/hooks/useAuth";
import { deleteMyAccount } from "@/lib/account.functions";
import { naira, timeAgo } from "@/lib/format";
import { uploadFile } from "@/lib/storage";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const DEFAULT_WHATSAPP_CHANNEL = "https://whatsapp.com/channel/0029VbEJh5RK0AwEi6L5y5H44";
const DEFAULT_TELEGRAM_CHANNEL = "https://t.me/readx_app";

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

  const [copied, setCopied] = useState(false);
  const [referralLink, setReferralLink] = useState("");

  useEffect(() => {
    if (!profile?.referral_code) {
      setReferralLink("");
      return;
    }
    const link = new URL("/auth", window.location.origin);
    link.searchParams.set("ref", profile.referral_code);
    setReferralLink(link.toString());
  }, [profile?.referral_code]);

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

  const releaseChannels = useQuery({
    queryKey: ["readx-release-channels"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("platform_settings")
        .select("key,value")
        .in("key", ["whatsapp_channel_url", "telegram_channel_url"]);
      if (error) throw error;
      const whatsapp = data?.find((row) => row.key === "whatsapp_channel_url")?.value;
      const telegram = data?.find((row) => row.key === "telegram_channel_url")?.value;
      return {
        whatsapp: typeof whatsapp === "string" && whatsapp ? whatsapp : DEFAULT_WHATSAPP_CHANNEL,
        telegram: typeof telegram === "string" && telegram ? telegram : DEFAULT_TELEGRAM_CHANNEL,
      };
    },
  });

  const uploadAvatar = useMutation({
    mutationFn: async (file: File) => {
      if (!file.type.startsWith("image/")) throw new Error("Please choose an image");
      if (file.size > 5 * 1024 * 1024) throw new Error("Image must be under 5MB");
      const path = await uploadFile("avatars", user!.id, file);
      const { error } = await supabase.from("profiles").update({ avatar_url: path }).eq("id", user!.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Profile picture updated");
      qc.invalidateQueries({ queryKey: ["profile"] });
    },
    onError: (e: Error) => toast.error(e.message),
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

  const deleteAccountFn = useServerFn(deleteMyAccount);
  const deleteAccount = useMutation({
    mutationFn: async () => {
      await deleteAccountFn();
    },
    onSuccess: async () => {
      toast.success("Account deleted");
      await supabase.auth.signOut();
      navigate({ to: "/auth" });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    navigate({ to: "/auth" });
  };

  const shareText = "Join me on ReadX to discover stories and publish your own.";
  const encodedReferralLink = encodeURIComponent(referralLink);
  const encodedShareText = encodeURIComponent(shareText);
  const referralShareTargets = [
    { label: "WhatsApp", icon: MessageCircle, href: `https://wa.me/?text=${encodeURIComponent(`${shareText} ${referralLink}`)}` },
    { label: "Telegram", icon: Send, href: `https://t.me/share/url?url=${encodedReferralLink}&text=${encodedShareText}` },
    { label: "Facebook", icon: Share2, href: `https://www.facebook.com/sharer/sharer.php?u=${encodedReferralLink}` },
    { label: "X", icon: Share2, href: `https://twitter.com/intent/tweet?text=${encodedShareText}&url=${encodedReferralLink}` },
  ];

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
          <div className="absolute -top-8 left-1/2 h-28 w-28 -translate-x-1/2 rounded-full bg-primary/20 blur-2xl" />
          <div className="relative flex flex-col items-center text-center">
            <div className="relative">
              <div className="rounded-full bg-primary p-[3px] shadow-[0_0_24px_-4px_var(--primary)]">
                <UserAvatar path={profile?.avatar_url} className="h-28 w-28 ring-0" />
              </div>
              <label
                className="absolute -bottom-1 -right-1 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg transition-transform active:scale-95"
                aria-label="Change profile picture"
              >
                {uploadAvatar.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Pencil className="h-4 w-4" />}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) uploadAvatar.mutate(f);
                    e.target.value = "";
                  }}
                />
              </label>
            </div>
            <h2 className="font-display mt-3 truncate text-2xl font-black">
              {profile?.full_name || profile?.username}
            </h2>
            <p className="text-sm text-muted-foreground">@{profile?.username}</p>
            <div className="mt-2 flex flex-wrap justify-center gap-1.5">
              {profile?.is_author && <Badge>User</Badge>}
              {roles.map((r) => (
                <Badge key={r} variant="secondary">
                  {r.replace("_", " ")}
                </Badge>
              ))}
              <Badge variant="outline">Joined {timeAgo(profile?.created_at)}</Badge>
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

      <Link
        to="/account"
        className="glass mt-4 flex items-center gap-3 rounded-2xl p-4 text-sm font-semibold"
      >
        <UserRound className="h-4 w-4 text-primary" />
        <span>
          Account details
          <span className="block text-[0.7rem] font-normal text-muted-foreground">
            Edit your name, username and bio
          </span>
        </span>
      </Link>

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
      </section>

      <section className="mt-4">
        <h3 className="font-display text-sm font-bold">Release updates</h3>
        <a
          href={releaseChannels.data?.whatsapp ?? DEFAULT_WHATSAPP_CHANNEL}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Follow ReadX on WhatsApp"
          className="glass mt-2 flex items-center gap-3 rounded-2xl p-4 text-sm font-semibold transition-colors hover:border-primary/50"
        >
          <MessageCircle className="h-5 w-5 text-primary" />
          <span className="flex-1">WhatsApp channel</span>
          <ArrowUpRight className="h-4 w-4 text-muted-foreground" />
        </a>
        <a
          href={releaseChannels.data?.telegram ?? DEFAULT_TELEGRAM_CHANNEL}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Follow ReadX on Telegram"
          className="glass mt-2 flex items-center gap-3 rounded-2xl p-4 text-sm font-semibold transition-colors hover:border-primary/50"
        >
          <Send className="h-5 w-5 text-primary" />
          <span className="flex-1">Telegram channel</span>
          <ArrowUpRight className="h-4 w-4 text-muted-foreground" />
        </a>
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
              try {
                await navigator.clipboard.writeText(referralLink);
                setCopied(true);
                toast.success("Referral link copied");
                setTimeout(() => setCopied(false), 2000);
              } catch {
                toast.error("Could not copy the referral link");
              }
            }}
            disabled={!referralLink}
          >
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button type="button" variant="secondary" size="icon" aria-label="Share referral link" disabled={!referralLink}>
                <Share2 className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>Share your link</DropdownMenuLabel>
              {referralShareTargets.map(({ label, icon: Icon, href }) => (
                <DropdownMenuItem key={label} asChild>
                  <a href={href} target="_blank" rel="noopener noreferrer">
                    <Icon className="h-4 w-4" />
                    {label}
                  </a>
                </DropdownMenuItem>
              ))}
              <DropdownMenuItem
                onSelect={(event) => {
                  event.preventDefault();
                  if (typeof navigator.share !== "function") {
                    toast.info("Choose a social app above to share your link");
                    return;
                  }
                  void navigator.share({ title: "ReadX", text: shareText, url: referralLink }).catch((error: Error) => {
                    if (error.name !== "AbortError") toast.error("Could not open the share menu");
                  });
                }}
              >
                <Share2 className="h-4 w-4" />
                More options
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        <div className="mt-2 rounded-xl bg-background/40 px-3 py-2.5">
          <p className="text-[0.7rem] text-muted-foreground">Your referral link</p>
          <p className="mt-1 select-all break-all font-mono text-xs leading-relaxed">
            {referralLink || "Preparing your link…"}
          </p>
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

      {isStaff && (
        <Link
          to="/admin"
          className="glass mt-4 flex items-center gap-3 rounded-2xl p-4 text-sm font-semibold"
        >
          <Shield className="h-4 w-4 text-primary" /> Admin panel
        </Link>
      )}

      <div className="mt-4 grid gap-2">
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="ghost" className="w-full text-destructive">
              <LogOut className="mr-2 h-4 w-4" /> Sign out
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Sign out of ReadX?</AlertDialogTitle>
              <AlertDialogDescription>
                You can sign back in anytime with your email and password. Your library, wallet and drafts stay safe.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Stay signed in</AlertDialogCancel>
              <AlertDialogAction onClick={handleSignOut}>Sign out</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="ghost" className="w-full text-destructive">
              <Trash2 className="mr-2 h-4 w-4" /> Delete account
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete your account forever?</AlertDialogTitle>
              <AlertDialogDescription>
                This permanently removes your profile, library, wallet balance, purchases, novels and earnings. Any
                money left in your wallet is lost. This cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Keep my account</AlertDialogCancel>
              <AlertDialogAction
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                onClick={() => deleteAccount.mutate()}
              >
                Delete forever
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </AppShell>
  );
}
