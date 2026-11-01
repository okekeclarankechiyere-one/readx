import { useQuery } from "@tanstack/react-query";
import { UserRound } from "lucide-react";
import { signedUrl } from "@/lib/storage";
import { cn } from "@/lib/utils";

export function UserAvatar({ path, className }: { path: string | null | undefined; className?: string }) {
  const url = useQuery({
    queryKey: ["avatar-url", path],
    enabled: !!path,
    staleTime: 50 * 60 * 1000,
    queryFn: () => signedUrl("avatars", path!, 3600),
  });
  return (
    <div className={cn("flex items-center justify-center overflow-hidden rounded-full bg-primary/15 text-primary", className)}>
      {url.data ? (
        <img src={url.data} alt="Profile picture" className="h-full w-full object-cover" />
      ) : (
        <UserRound className="h-1/2 w-1/2" />
      )}
    </div>
  );
}
