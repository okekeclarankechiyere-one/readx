import { useQuery } from "@tanstack/react-query";
import { BookOpen } from "lucide-react";
import { signedUrl } from "@/lib/storage";
import { cn } from "@/lib/utils";

export function useCoverUrl(path: string | null | undefined) {
  return useQuery({
    queryKey: ["cover", path],
    enabled: !!path,
    staleTime: 30 * 60 * 1000,
    queryFn: () => signedUrl("covers", path!),
  });
}

export function CoverImage({
  path,
  title,
  className,
}: {
  path: string | null | undefined;
  title: string;
  className?: string;
}) {
  const { data: url } = useCoverUrl(path);

  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-xl bg-secondary shadow-lg shadow-black/40",
        className,
      )}
    >
      {url ? (
        <img src={url} alt={`${title} cover`} loading="lazy" className="h-full w-full object-cover" />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-secondary via-card to-background p-3 text-center">
          <BookOpen className="h-5 w-5 text-primary/70" />
          <span className="font-display line-clamp-3 text-[0.7rem] leading-tight text-muted-foreground">
            {title}
          </span>
        </div>
      )}
      <div className="pointer-events-none absolute inset-0 rounded-xl ring-1 ring-inset ring-white/10" />
    </div>
  );
}
