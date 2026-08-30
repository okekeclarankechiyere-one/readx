import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Check, Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { RequireAuth } from "@/components/RequireAuth";
import { supabase } from "@/integrations/supabase/client";
import { useProfile } from "@/hooks/useAuth";
import { fetchGenres } from "@/lib/queries";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/onboarding")({
  head: () => ({
    meta: [
      { title: "Pick your genres — ReadX" },
      {
        name: "description",
        content: "Tell ReadX what you love reading and we'll tune your homepage recommendations to match.",
      },
      { property: "og:title", content: "Pick your genres — ReadX" },
      { property: "og:description", content: "Personalise your ReadX reading recommendations in one tap." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => (
    <RequireAuth>
      <Onboarding />
    </RequireAuth>
  ),
});

function Onboarding() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data: profile, user } = useProfile();
  const [picked, setPicked] = useState<string[]>([]);
  const genres = useQuery({ queryKey: ["genres"], queryFn: fetchGenres });

  const selected = picked.length ? picked : (profile?.favourite_genres ?? []);

  const save = useMutation({
    mutationFn: async (skip: boolean) => {
      if (!user) return;
      const { error } = await supabase
        .from("profiles")
        .update({
          onboarded: true,
          ...(skip ? {} : { favourite_genres: selected }),
        })
        .eq("id", user.id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["profile"] });
      navigate({ to: "/" });
    },
    onError: () => toast.error("Couldn't save your preferences — please try again."),
  });

  function toggle(slug: string) {
    setPicked((prev) => {
      const base = prev.length ? prev : (profile?.favourite_genres ?? []);
      return base.includes(slug) ? base.filter((s) => s !== slug) : [...base, slug];
    });
  }

  return (
    <div className="mx-auto flex min-h-screen max-w-lg flex-col px-5 py-10">
      <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary/15 text-primary">
        <Sparkles className="h-5 w-5" />
      </span>
      <h1 className="font-display mt-5 text-3xl font-black leading-tight">What do you love reading?</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Pick a few genres and we'll shape your homepage around them. You can change this any time.
      </p>

      <div className="mt-6 flex flex-wrap gap-2">
        {genres.isLoading && <Loader2 className="h-5 w-5 animate-spin text-primary" />}
        {(genres.data ?? []).map((g) => {
          const on = selected.includes(g.slug);
          return (
            <button
              key={g.slug}
              onClick={() => toggle(g.slug)}
              aria-pressed={on}
              className={cn(
                "flex items-center gap-1.5 rounded-full border px-4 py-2 text-sm transition-colors",
                on ? "border-primary bg-primary/10 font-semibold text-primary" : "border-border text-muted-foreground",
              )}
            >
              {on && <Check className="h-3.5 w-3.5" />}
              {g.name}
            </button>
          );
        })}
      </div>

      <div className="mt-auto space-y-2 pt-10">
        <Button
          className="w-full rounded-full font-bold"
          disabled={save.isPending || selected.length === 0}
          onClick={() => save.mutate(false)}
        >
          {save.isPending ? "Saving…" : `Continue${selected.length ? ` · ${selected.length} picked` : ""}`}
        </Button>
        <Button variant="ghost" className="w-full rounded-full" onClick={() => save.mutate(true)}>
          Skip for now
        </Button>
      </div>
    </div>
  );
}
