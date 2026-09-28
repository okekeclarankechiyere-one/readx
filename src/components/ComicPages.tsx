import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { comicPages } from "@/lib/pdf-chapters";

export function ComicPages({ content }: { content: string }) {
  const paths = comicPages(content);
  const urls = useQuery({
    queryKey: ["comic-urls", content],
    staleTime: 50 * 60 * 1000,
    queryFn: async () => {
      if (!paths.length) return [];
      const { data, error } = await supabase.storage.from("comic-pages").createSignedUrls(paths, 3600);
      if (error) throw error;
      return (data ?? []).map((d) => d.signedUrl).filter(Boolean) as string[];
    },
  });
  if (urls.isLoading)
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  return (
    <div className="-mx-5 space-y-1">
      {(urls.data ?? []).map((u, i) => (
        <img key={i} src={u} alt={`Page ${i + 1}`} loading="lazy" className="w-full" />
      ))}
    </div>
  );
}
