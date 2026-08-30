import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useProfile } from "@/hooks/useAuth";

export type ReaderTheme = "light" | "dark" | "sepia";
export type ReaderFont = "serif" | "sans";

export type ReadingPrefs = {
  fontSize: number;
  lineHeight: number;
  width: number;
  font: ReaderFont;
  theme: ReaderTheme;
};

export const defaultPrefs: ReadingPrefs = {
  fontSize: 17,
  lineHeight: 1.8,
  width: 40,
  font: "serif",
  theme: "dark",
};

function coerce(raw: unknown): ReadingPrefs {
  const p = (raw ?? {}) as Partial<Record<keyof ReadingPrefs, unknown>>;
  return {
    fontSize: typeof p.fontSize === "number" ? p.fontSize : defaultPrefs.fontSize,
    lineHeight: typeof p.lineHeight === "number" ? p.lineHeight : defaultPrefs.lineHeight,
    width: typeof p.width === "number" ? p.width : defaultPrefs.width,
    font: p.font === "sans" || p.font === "serif" ? p.font : defaultPrefs.font,
    theme:
      p.theme === "light" || p.theme === "dark" || p.theme === "sepia" ? p.theme : defaultPrefs.theme,
  };
}

/** Reading preferences persisted on the user's profile so they sync across devices. */
export function useReadingPrefs() {
  const { data: profile, user } = useProfile();
  const qc = useQueryClient();
  const prefs = coerce(profile?.reading_prefs);

  const update = useMutation({
    mutationFn: async (patch: Partial<ReadingPrefs>) => {
      if (!user) return;
      const next = { ...prefs, ...patch };
      const { error } = await supabase
        .from("profiles")
        .update({ reading_prefs: next })
        .eq("id", user.id);
      if (error) throw error;
      return next;
    },
    onMutate: async (patch) => {
      qc.setQueryData(["profile", user?.id], (old: unknown) =>
        old ? { ...(old as object), reading_prefs: { ...prefs, ...patch } } : old,
      );
    },
  });

  return { prefs, setPrefs: (patch: Partial<ReadingPrefs>) => update.mutate(patch) };
}

export const readerThemeStyles: Record<ReaderTheme, { bg: string; fg: string; muted: string }> = {
  light: { bg: "#faf9f7", fg: "#1c1b19", muted: "#6c6a66" },
  sepia: { bg: "#f4ecd8", fg: "#4a3f2f", muted: "#7c6b53" },
  dark: { bg: "#0f1115", fg: "#e8e6e3", muted: "#96938e" },
};
