import { supabase } from "@/integrations/supabase/client";
import type { BookSummary } from "@/components/BookCard";

export const BOOK_SELECT =
  "id,title,subtitle,cover_url,is_free,price_kobo,rating_sum,rating_count,reads_count,sales_count,genre,description,author_id,status,tags,language,age_rating,created_at,published_at,profiles!books_author_id_fkey(username,full_name)";

export type BookRow = BookSummary & {
  subtitle: string | null;
  description: string;
  author_id: string;
  status: string;
  tags: string[];
  language: string;
  age_rating: string;
  created_at: string;
  published_at: string | null;
};

export async function fetchApprovedBooks(opts: {
  order?: "reads_count" | "created_at" | "sales_count" | "rating_sum";
  genre?: string;
  free?: boolean;
  search?: string;
  limit?: number;
  format?: "novel" | "comic";
}) {
  let q = supabase.from("books").select(BOOK_SELECT).eq("status", "approved");
  if (opts.genre) q = q.eq("genre", opts.genre);
  if (opts.free !== undefined) q = q.eq("is_free", opts.free);
  if (opts.format) q = q.eq("format" as never, opts.format as never);
  if (opts.search) q = q.or(`title.ilike.%${opts.search}%,description.ilike.%${opts.search}%`);
  q = q.order(opts.order ?? "created_at", { ascending: false }).limit(opts.limit ?? 20);
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []) as unknown as BookRow[];
}

export async function fetchGenres() {
  const { data, error } = await supabase.from("genres").select("*").order("sort_order");
  if (error) throw error;
  return data ?? [];
}
