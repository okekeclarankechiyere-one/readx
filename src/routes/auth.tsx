import { createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { BookOpen, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/PasswordInput";
import { naira } from "@/lib/format";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in to ReadX — Novel marketplace" },
      {
        name: "description",
        content: "Create a ReadX account to read serialised novels, fund your wallet and publish your own stories.",
      },
      { property: "og:title", content: "Sign in to ReadX" },
      { property: "og:description", content: "Read, publish and earn on ReadX." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [refCode, setRefCode] = useState("");
  const [promoCode, setPromoCode] = useState("");

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) navigate({ to: "/" });
    });
    const stored = typeof window !== "undefined" ? localStorage.getItem("luddy_ref") : null;
    const fromUrl = typeof window !== "undefined" ? new URLSearchParams(location.search).get("ref") : null;
    if (fromUrl) localStorage.setItem("luddy_ref", fromUrl);
    if (fromUrl || stored) setRefCode(fromUrl || stored || "");
  }, [navigate]);

  async function bootstrap() {
    const { data: profile } = await supabase.rpc("ensure_profile", {
      ...(fullName ? { p_full_name: fullName } : {}),
      ...(refCode ? { p_ref_code: refCode } : {}),
    });
    if (typeof window !== "undefined") localStorage.removeItem("luddy_ref");

    const pending =
      promoCode.trim() || (typeof window !== "undefined" ? localStorage.getItem("readx_promo") : null) || "";
    if (pending) {
      const { data: promo, error: promoError } = await supabase.rpc("redeem_promo_code", { p_code: pending });
      if (promoError) {
        toast.error(promoError.message);
      } else {
        const row = promo as { amount_kobo?: number } | null;
        toast.success(`Promo applied — ${naira(row?.amount_kobo ?? 0)} added to your wallet`);
      }
      if (typeof window !== "undefined") localStorage.removeItem("readx_promo");
    }

    await router.invalidate();
    const row = (Array.isArray(profile) ? profile[0] : profile) as { onboarded?: boolean } | null;
    navigate({ to: row && row.onboarded === false ? "/onboarding" : "/" });
  }

  async function signIn(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setLoading(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Welcome back");
    await bootstrap();
  }

  async function signUp(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: `${window.location.origin}/`,
        data: { full_name: fullName },
      },
    });
    setLoading(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    const { data } = await supabase.auth.getSession();
    if (!data.session) {
      if (promoCode.trim() && typeof window !== "undefined") {
        localStorage.setItem("readx_promo", promoCode.trim());
      }
      toast.success("Check your email to confirm your account");
      return;
    }
    toast.success("Account created");
    await bootstrap();
  }




  return (
    <div className="relative flex min-h-screen flex-col justify-center overflow-hidden px-5 py-10">
      <div className="pointer-events-none absolute -top-32 left-1/2 h-72 w-72 -translate-x-1/2 rounded-full bg-primary/20 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 right-0 h-64 w-64 rounded-full bg-accent/20 blur-3xl" />
      <div className="relative mx-auto w-full max-w-sm">
        <div className="mb-8 text-center">
          <span className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/15">
            <BookOpen className="h-7 w-7 text-primary" />
          </span>
          <h1 className="font-display gold-text text-4xl font-black">ReadX</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Stories worth staying up for. Read, publish and earn.
          </p>
        </div>

        <div className="glass rounded-3xl p-5">
          <Tabs defaultValue="signin">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="signin">Sign in</TabsTrigger>
              <TabsTrigger value="signup">Create account</TabsTrigger>
            </TabsList>

            <TabsContent value="signin" className="mt-4">
              <form onSubmit={signIn} className="space-y-3">
                <div className="space-y-1.5">
                  <Label htmlFor="si-email">Email</Label>
                  <Input
                    id="si-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="si-pass">Password</Label>
                  <PasswordInput
                    id="si-pass"
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </div>
                <Button type="submit" className="w-full" disabled={loading}>
                  {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Sign in
                </Button>
              </form>
            </TabsContent>

            <TabsContent value="signup" className="mt-4">
              <form onSubmit={signUp} className="space-y-3">
                <div className="space-y-1.5">
                  <Label htmlFor="su-name">Full name</Label>
                  <Input
                    id="su-name"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="su-email">Email</Label>
                  <Input
                    id="su-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="su-pass">Password</Label>
                  <PasswordInput
                    id="su-pass"
                    autoComplete="new-password"
                    minLength={6}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="su-ref">Referral code (optional)</Label>
                  <Input id="su-ref" value={refCode} onChange={(e) => setRefCode(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="su-promo">Promo code (optional)</Label>
                  <Input
                    id="su-promo"
                    placeholder="ENTER PROMO CODE"
                    value={promoCode}
                    onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                  />
                  <p className="text-[0.7rem] text-muted-foreground">
                    Valid codes credit real cash to your wallet on sign up.
                  </p>
                </div>
                <Button type="submit" className="w-full" disabled={loading}>
                  {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Create account
                </Button>
              </form>
            </TabsContent>
          </Tabs>
        </div>

      </div>
    </div>
  );
}
