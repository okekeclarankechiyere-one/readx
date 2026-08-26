import { Link } from "@tanstack/react-router";
import { Star } from "lucide-react";
import { CoverImage } from "@/components/CoverImage";
import { naira, rating, compact } from "@/lib/format";
import { cn } from "@/lib/utils";

export type BookSummary = {
  id: string;
  title: string;
  cover_url: string | null;
  is_free: boolean;
  price_kobo: number;
  rating_sum: number;
  rating_count: number;
  reads_count: number;
  genre: string;
  profiles?: { username: string; full_name: string } | null;
};

export function BookCard({ book, className }: { book: BookSummary; className?: string }) {
  return (
    <Link
      to="/book/$bookId"
      params={{ bookId: book.id }}
      className={cn("group block w-[7.5rem] shrink-0 sm:w-36", className)}
    >
      <CoverImage
        path={book.cover_url}
        title={book.title}
        className="aspect-[2/3] w-full transition-transform duration-300 group-active:scale-95 sm:group-hover:-translate-y-1"
      />
      <p className="mt-2 line-clamp-2 text-xs font-semibold leading-snug">{book.title}</p>
      <p className="line-clamp-1 text-[0.68rem] text-muted-foreground">
        {book.profiles?.full_name || book.profiles?.username || "Unknown author"}
      </p>
      <div className="mt-1 flex items-center justify-between text-[0.68rem]">
        <span className={cn("font-semibold", book.is_free ? "text-success" : "text-primary")}>
          {book.is_free ? "Free" : naira(book.price_kobo)}
        </span>
        <span className="flex items-center gap-1 text-muted-foreground">
          <Star className="h-3 w-3 fill-primary text-primary" />
          {rating(book.rating_sum, book.rating_count)}
          <span className="opacity-60">· {compact(book.reads_count)}</span>
        </span>
      </div>
    </Link>
  );
}
