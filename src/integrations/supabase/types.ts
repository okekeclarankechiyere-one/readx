export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.17"
  }
  public: {
    Tables: {
      audit_logs: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          id: string
          metadata: Json
          target_id: string | null
          target_type: string | null
        }
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          id?: string
          metadata?: Json
          target_id?: string | null
          target_type?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          id?: string
          metadata?: Json
          target_id?: string | null
          target_type?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      book_scans: {
        Row: {
          age_fit: string | null
          author_id: string
          book_id: string
          chapter_count: number | null
          completed_at: string | null
          created_at: string
          id: string
          model: string | null
          monetization: string | null
          overall_score: number | null
          price_fit: string | null
          reason: string | null
          report: Json | null
          rule_violations: Json
          suggested_age_rating: string | null
          suggested_price_kobo: number | null
          summary: string | null
          verdict: string
          word_count: number | null
        }
        Insert: {
          age_fit?: string | null
          author_id: string
          book_id: string
          chapter_count?: number | null
          completed_at?: string | null
          created_at?: string
          id?: string
          model?: string | null
          monetization?: string | null
          overall_score?: number | null
          price_fit?: string | null
          reason?: string | null
          report?: Json | null
          rule_violations?: Json
          suggested_age_rating?: string | null
          suggested_price_kobo?: number | null
          summary?: string | null
          verdict?: string
          word_count?: number | null
        }
        Update: {
          age_fit?: string | null
          author_id?: string
          book_id?: string
          chapter_count?: number | null
          completed_at?: string | null
          created_at?: string
          id?: string
          model?: string | null
          monetization?: string | null
          overall_score?: number | null
          price_fit?: string | null
          reason?: string | null
          report?: Json | null
          rule_violations?: Json
          suggested_age_rating?: string | null
          suggested_price_kobo?: number | null
          summary?: string | null
          verdict?: string
          word_count?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "book_scans_book_id_fkey"
            columns: ["book_id"]
            isOneToOne: false
            referencedRelation: "books"
            referencedColumns: ["id"]
          },
        ]
      }
      bookmarks: {
        Row: {
          book_id: string
          chapter_id: string | null
          created_at: string
          id: string
          user_id: string
        }
        Insert: {
          book_id: string
          chapter_id?: string | null
          created_at?: string
          id?: string
          user_id: string
        }
        Update: {
          book_id?: string
          chapter_id?: string | null
          created_at?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bookmarks_book_id_fkey"
            columns: ["book_id"]
            isOneToOne: false
            referencedRelation: "books"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookmarks_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "chapters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookmarks_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      books: {
        Row: {
          age_rating: string
          author_id: string
          cover_url: string | null
          created_at: string
          description: string
          featured: boolean
          format: string
          genre: string
          id: string
          is_free: boolean
          language: string
          license: string
          price_kobo: number
          published_at: string | null
          rating_count: number
          rating_sum: number
          reads_count: number
          rejection_reason: string | null
          sales_count: number
          status: Database["public"]["Enums"]["book_status"]
          submitted_at: string | null
          subtitle: string | null
          tags: string[]
          title: string
          updated_at: string
        }
        Insert: {
          age_rating?: string
          author_id: string
          cover_url?: string | null
          created_at?: string
          description?: string
          featured?: boolean
          format?: string
          genre?: string
          id?: string
          is_free?: boolean
          language?: string
          license?: string
          price_kobo?: number
          published_at?: string | null
          rating_count?: number
          rating_sum?: number
          reads_count?: number
          rejection_reason?: string | null
          sales_count?: number
          status?: Database["public"]["Enums"]["book_status"]
          submitted_at?: string | null
          subtitle?: string | null
          tags?: string[]
          title: string
          updated_at?: string
        }
        Update: {
          age_rating?: string
          author_id?: string
          cover_url?: string | null
          created_at?: string
          description?: string
          featured?: boolean
          format?: string
          genre?: string
          id?: string
          is_free?: boolean
          language?: string
          license?: string
          price_kobo?: number
          published_at?: string | null
          rating_count?: number
          rating_sum?: number
          reads_count?: number
          rejection_reason?: string | null
          sales_count?: number
          status?: Database["public"]["Enums"]["book_status"]
          submitted_at?: string | null
          subtitle?: string | null
          tags?: string[]
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "books_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "books_genre_fkey"
            columns: ["genre"]
            isOneToOne: false
            referencedRelation: "genres"
            referencedColumns: ["slug"]
          },
        ]
      }
      chapters: {
        Row: {
          book_id: string
          chapter_number: number
          content: string
          created_at: string
          id: string
          is_published: boolean
          title: string
          updated_at: string
          word_count: number
        }
        Insert: {
          book_id: string
          chapter_number: number
          content?: string
          created_at?: string
          id?: string
          is_published?: boolean
          title?: string
          updated_at?: string
          word_count?: number
        }
        Update: {
          book_id?: string
          chapter_number?: number
          content?: string
          created_at?: string
          id?: string
          is_published?: boolean
          title?: string
          updated_at?: string
          word_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "chapters_book_id_fkey"
            columns: ["book_id"]
            isOneToOne: false
            referencedRelation: "books"
            referencedColumns: ["id"]
          },
        ]
      }
      deposits: {
        Row: {
          account_name: string | null
          account_number: string | null
          admin_note: string | null
          amount_kobo: number
          bank_name: string | null
          completed_at: string | null
          created_at: string
          currency: string
          failure_reason: string | null
          id: string
          metadata: Json
          method: string
          payment_type: string
          proof_url: string | null
          provider: string
          provider_transaction_id: string | null
          reference: string
          reviewed_at: string | null
          reviewed_by: string | null
          sender_name: string | null
          status: Database["public"]["Enums"]["deposit_status"]
          updated_at: string
          user_id: string
        }
        Insert: {
          account_name?: string | null
          account_number?: string | null
          admin_note?: string | null
          amount_kobo: number
          bank_name?: string | null
          completed_at?: string | null
          created_at?: string
          currency?: string
          failure_reason?: string | null
          id?: string
          metadata?: Json
          method?: string
          payment_type?: string
          proof_url?: string | null
          provider?: string
          provider_transaction_id?: string | null
          reference: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          sender_name?: string | null
          status?: Database["public"]["Enums"]["deposit_status"]
          updated_at?: string
          user_id: string
        }
        Update: {
          account_name?: string | null
          account_number?: string | null
          admin_note?: string | null
          amount_kobo?: number
          bank_name?: string | null
          completed_at?: string | null
          created_at?: string
          currency?: string
          failure_reason?: string | null
          id?: string
          metadata?: Json
          method?: string
          payment_type?: string
          proof_url?: string | null
          provider?: string
          provider_transaction_id?: string | null
          reference?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          sender_name?: string | null
          status?: Database["public"]["Enums"]["deposit_status"]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "deposits_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deposits_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      device_signals: {
        Row: {
          device_hash: string
          first_seen: string
          last_seen: string
          user_id: string
        }
        Insert: {
          device_hash: string
          first_seen?: string
          last_seen?: string
          user_id: string
        }
        Update: {
          device_hash?: string
          first_seen?: string
          last_seen?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "device_signals_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      follows: {
        Row: {
          author_id: string
          created_at: string
          follower_id: string
        }
        Insert: {
          author_id: string
          created_at?: string
          follower_id: string
        }
        Update: {
          author_id?: string
          created_at?: string
          follower_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "follows_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "follows_follower_id_fkey"
            columns: ["follower_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      genres: {
        Row: {
          name: string
          slug: string
          sort_order: number
        }
        Insert: {
          name: string
          slug: string
          sort_order?: number
        }
        Update: {
          name?: string
          slug?: string
          sort_order?: number
        }
        Relationships: []
      }
      library: {
        Row: {
          book_id: string
          created_at: string
          user_id: string
        }
        Insert: {
          book_id: string
          created_at?: string
          user_id: string
        }
        Update: {
          book_id?: string
          created_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "library_book_id_fkey"
            columns: ["book_id"]
            isOneToOne: false
            referencedRelation: "books"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "library_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string
          created_at: string
          id: string
          link: string | null
          read: boolean
          title: string
          type: string
          user_id: string
        }
        Insert: {
          body?: string
          created_at?: string
          id?: string
          link?: string | null
          read?: boolean
          title: string
          type: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          link?: string | null
          read?: boolean
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_settings: {
        Row: {
          key: string
          updated_at: string
          value: Json
        }
        Insert: {
          key: string
          updated_at?: string
          value: Json
        }
        Update: {
          key?: string
          updated_at?: string
          value?: Json
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          bio: string | null
          country: string | null
          created_at: string
          favourite_genres: string[]
          full_name: string
          id: string
          is_author: boolean
          onboarded: boolean
          reading_prefs: Json
          referral_code: string
          referred_by: string | null
          suspended: boolean
          updated_at: string
          username: string
        }
        Insert: {
          avatar_url?: string | null
          bio?: string | null
          country?: string | null
          created_at?: string
          favourite_genres?: string[]
          full_name?: string
          id: string
          is_author?: boolean
          onboarded?: boolean
          reading_prefs?: Json
          referral_code: string
          referred_by?: string | null
          suspended?: boolean
          updated_at?: string
          username: string
        }
        Update: {
          avatar_url?: string | null
          bio?: string | null
          country?: string | null
          created_at?: string
          favourite_genres?: string[]
          full_name?: string
          id?: string
          is_author?: boolean
          onboarded?: boolean
          reading_prefs?: Json
          referral_code?: string
          referred_by?: string | null
          suspended?: boolean
          updated_at?: string
          username?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_referred_by_fkey"
            columns: ["referred_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      promo_codes: {
        Row: {
          active: boolean
          amount_kobo: number
          code: string
          created_at: string
          created_by: string | null
          expires_at: string | null
          id: string
          max_uses: number
          updated_at: string
          uses_count: number
        }
        Insert: {
          active?: boolean
          amount_kobo: number
          code: string
          created_at?: string
          created_by?: string | null
          expires_at?: string | null
          id?: string
          max_uses?: number
          updated_at?: string
          uses_count?: number
        }
        Update: {
          active?: boolean
          amount_kobo?: number
          code?: string
          created_at?: string
          created_by?: string | null
          expires_at?: string | null
          id?: string
          max_uses?: number
          updated_at?: string
          uses_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "promo_codes_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      promo_redemptions: {
        Row: {
          amount_kobo: number
          created_at: string
          id: string
          promo_id: string
          user_id: string
        }
        Insert: {
          amount_kobo: number
          created_at?: string
          id?: string
          promo_id: string
          user_id: string
        }
        Update: {
          amount_kobo?: number
          created_at?: string
          id?: string
          promo_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "promo_redemptions_promo_id_fkey"
            columns: ["promo_id"]
            isOneToOne: false
            referencedRelation: "promo_codes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "promo_redemptions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      purchases: {
        Row: {
          amount_kobo: number
          author_earning_kobo: number
          author_id: string
          book_id: string
          created_at: string
          id: string
          platform_fee_kobo: number
          reference: string
          user_id: string
        }
        Insert: {
          amount_kobo: number
          author_earning_kobo: number
          author_id: string
          book_id: string
          created_at?: string
          id?: string
          platform_fee_kobo: number
          reference: string
          user_id: string
        }
        Update: {
          amount_kobo?: number
          author_earning_kobo?: number
          author_id?: string
          book_id?: string
          created_at?: string
          id?: string
          platform_fee_kobo?: number
          reference?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "purchases_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchases_book_id_fkey"
            columns: ["book_id"]
            isOneToOne: false
            referencedRelation: "books"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchases_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      reading_progress: {
        Row: {
          book_id: string
          chapter_id: string | null
          chapter_number: number
          completed: boolean
          last_read_at: string
          percent: number
          scroll_position: number
          user_id: string
        }
        Insert: {
          book_id: string
          chapter_id?: string | null
          chapter_number?: number
          completed?: boolean
          last_read_at?: string
          percent?: number
          scroll_position?: number
          user_id: string
        }
        Update: {
          book_id?: string
          chapter_id?: string | null
          chapter_number?: number
          completed?: boolean
          last_read_at?: string
          percent?: number
          scroll_position?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reading_progress_book_id_fkey"
            columns: ["book_id"]
            isOneToOne: false
            referencedRelation: "books"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reading_progress_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "chapters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reading_progress_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      referrals: {
        Row: {
          created_at: string
          id: string
          qualified: boolean
          referred_id: string
          referrer_id: string
          reward_kobo: number
          reward_paid: boolean
        }
        Insert: {
          created_at?: string
          id?: string
          qualified?: boolean
          referred_id: string
          referrer_id: string
          reward_kobo?: number
          reward_paid?: boolean
        }
        Update: {
          created_at?: string
          id?: string
          qualified?: boolean
          referred_id?: string
          referrer_id?: string
          reward_kobo?: number
          reward_paid?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "referrals_referred_id_fkey"
            columns: ["referred_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "referrals_referrer_id_fkey"
            columns: ["referrer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      reports: {
        Row: {
          admin_response: string | null
          book_id: string | null
          created_at: string
          description: string
          id: string
          reason: string
          reported_user_id: string | null
          reporter_id: string
          status: Database["public"]["Enums"]["report_status"]
        }
        Insert: {
          admin_response?: string | null
          book_id?: string | null
          created_at?: string
          description?: string
          id?: string
          reason: string
          reported_user_id?: string | null
          reporter_id: string
          status?: Database["public"]["Enums"]["report_status"]
        }
        Update: {
          admin_response?: string | null
          book_id?: string | null
          created_at?: string
          description?: string
          id?: string
          reason?: string
          reported_user_id?: string | null
          reporter_id?: string
          status?: Database["public"]["Enums"]["report_status"]
        }
        Relationships: [
          {
            foreignKeyName: "reports_book_id_fkey"
            columns: ["book_id"]
            isOneToOne: false
            referencedRelation: "books"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_reported_user_id_fkey"
            columns: ["reported_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      reviews: {
        Row: {
          body: string
          book_id: string
          created_at: string
          hidden: boolean
          id: string
          rating: number
          user_id: string
        }
        Insert: {
          body?: string
          book_id: string
          created_at?: string
          hidden?: boolean
          id?: string
          rating: number
          user_id: string
        }
        Update: {
          body?: string
          book_id?: string
          created_at?: string
          hidden?: boolean
          id?: string
          rating?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reviews_book_id_fkey"
            columns: ["book_id"]
            isOneToOne: false
            referencedRelation: "books"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reviews_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      wallet_transactions: {
        Row: {
          amount_kobo: number
          balance_after_kobo: number
          created_at: string
          description: string
          id: string
          metadata: Json
          reference: string
          status: Database["public"]["Enums"]["txn_status"]
          type: Database["public"]["Enums"]["txn_type"]
          user_id: string
        }
        Insert: {
          amount_kobo: number
          balance_after_kobo?: number
          created_at?: string
          description?: string
          id?: string
          metadata?: Json
          reference: string
          status?: Database["public"]["Enums"]["txn_status"]
          type: Database["public"]["Enums"]["txn_type"]
          user_id: string
        }
        Update: {
          amount_kobo?: number
          balance_after_kobo?: number
          created_at?: string
          description?: string
          id?: string
          metadata?: Json
          reference?: string
          status?: Database["public"]["Enums"]["txn_status"]
          type?: Database["public"]["Enums"]["txn_type"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wallet_transactions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      wallets: {
        Row: {
          balance_kobo: number
          earnings_kobo: number
          pending_earnings_kobo: number
          total_earnings_kobo: number
          updated_at: string
          user_id: string
        }
        Insert: {
          balance_kobo?: number
          earnings_kobo?: number
          pending_earnings_kobo?: number
          total_earnings_kobo?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          balance_kobo?: number
          earnings_kobo?: number
          pending_earnings_kobo?: number
          total_earnings_kobo?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wallets_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      withdrawals: {
        Row: {
          account_name: string
          account_number: string
          admin_note: string | null
          amount_kobo: number
          bank_name: string
          created_at: string
          id: string
          reference: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: Database["public"]["Enums"]["withdrawal_status"]
          user_id: string
        }
        Insert: {
          account_name: string
          account_number: string
          admin_note?: string | null
          amount_kobo: number
          bank_name: string
          created_at?: string
          id?: string
          reference: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["withdrawal_status"]
          user_id: string
        }
        Update: {
          account_name?: string
          account_number?: string
          admin_note?: string | null
          amount_kobo?: number
          bank_name?: string
          created_at?: string
          id?: string
          reference?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["withdrawal_status"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "withdrawals_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "withdrawals_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      admin_adjust_wallet: {
        Args: {
          p_amount_kobo: number
          p_note: string
          p_target?: string
          p_user: string
        }
        Returns: undefined
      }
      admin_clear_transactions: { Args: never; Returns: undefined }
      admin_stats: { Args: never; Returns: Json }
      ai_moderate_book: {
        Args: {
          p_book_id: string
          p_reason: string
          p_status: Database["public"]["Enums"]["book_status"]
        }
        Returns: undefined
      }
      author_delete_book: { Args: { p_book_id: string }; Returns: undefined }
      author_stats: { Args: { p_author: string }; Returns: Json }
      become_author: { Args: never; Returns: undefined }
      can_access_book: {
        Args: { _book_id: string; _user_id: string }
        Returns: boolean
      }
      clear_my_notifications: { Args: never; Returns: undefined }
      clear_my_transactions: { Args: never; Returns: undefined }
      create_deposit: {
        Args: {
          p_amount_kobo: number
          p_proof_url?: string
          p_sender_name?: string
        }
        Returns: {
          account_name: string | null
          account_number: string | null
          admin_note: string | null
          amount_kobo: number
          bank_name: string | null
          completed_at: string | null
          created_at: string
          currency: string
          failure_reason: string | null
          id: string
          metadata: Json
          method: string
          payment_type: string
          proof_url: string | null
          provider: string
          provider_transaction_id: string | null
          reference: string
          reviewed_at: string | null
          reviewed_by: string | null
          sender_name: string | null
          status: Database["public"]["Enums"]["deposit_status"]
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "deposits"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_flw_deposit: {
        Args: { p_amount_kobo: number }
        Returns: {
          account_name: string | null
          account_number: string | null
          admin_note: string | null
          amount_kobo: number
          bank_name: string | null
          completed_at: string | null
          created_at: string
          currency: string
          failure_reason: string | null
          id: string
          metadata: Json
          method: string
          payment_type: string
          proof_url: string | null
          provider: string
          provider_transaction_id: string | null
          reference: string
          reviewed_at: string | null
          reviewed_by: string | null
          sender_name: string | null
          status: Database["public"]["Enums"]["deposit_status"]
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "deposits"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      ensure_profile: {
        Args: { p_full_name?: string; p_ref_code?: string; p_username?: string }
        Returns: {
          avatar_url: string | null
          bio: string | null
          country: string | null
          created_at: string
          favourite_genres: string[]
          full_name: string
          id: string
          is_author: boolean
          onboarded: boolean
          reading_prefs: Json
          referral_code: string
          referred_by: string | null
          suspended: boolean
          updated_at: string
          username: string
        }
        SetofOptions: {
          from: "*"
          to: "profiles"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      flw_settle_deposit: {
        Args: {
          p_amount_kobo?: number
          p_currency?: string
          p_failure_reason?: string
          p_provider_txn_id?: string
          p_reference: string
          p_status: string
        }
        Returns: Json
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      increment_reads: { Args: { p_book_id: string }; Returns: undefined }
      is_admin: { Args: { _user_id: string }; Returns: boolean }
      is_staff: { Args: { _user_id: string }; Returns: boolean }
      ledger_move: {
        Args: {
          _amount: number
          _desc: string
          _meta?: Json
          _type: Database["public"]["Enums"]["txn_type"]
          _user: string
          _wallet_field?: string
        }
        Returns: string
      }
      log_action: {
        Args: { _action: string; _meta: Json; _tid: string; _ttype: string }
        Returns: undefined
      }
      mark_all_notifications_read: { Args: never; Returns: undefined }
      moderate_book: {
        Args: {
          p_book_id: string
          p_reason?: string
          p_status: Database["public"]["Enums"]["book_status"]
        }
        Returns: undefined
      }
      notify: {
        Args: {
          _body: string
          _link: string
          _title: string
          _type: string
          _user: string
        }
        Returns: undefined
      }
      process_withdrawal: {
        Args: {
          p_id: string
          p_note?: string
          p_status: Database["public"]["Enums"]["withdrawal_status"]
        }
        Returns: undefined
      }
      purchase_book: { Args: { p_book_id: string }; Returns: Json }
      redeem_promo_code: { Args: { p_code: string }; Returns: Json }
      request_withdrawal: {
        Args: {
          p_account_name: string
          p_account_number: string
          p_amount_kobo: number
          p_bank: string
        }
        Returns: {
          account_name: string
          account_number: string
          admin_note: string | null
          amount_kobo: number
          bank_name: string
          created_at: string
          id: string
          reference: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: Database["public"]["Enums"]["withdrawal_status"]
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "withdrawals"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      review_deposit: {
        Args: { p_approve: boolean; p_id: string; p_note?: string }
        Returns: undefined
      }
      set_user_role: {
        Args: {
          p_grant: boolean
          p_role: Database["public"]["Enums"]["app_role"]
          p_user: string
        }
        Returns: undefined
      }
      set_user_suspended: {
        Args: { p_suspended: boolean; p_user: string }
        Returns: undefined
      }
      setting_num: { Args: { _default: number; _key: string }; Returns: number }
      submit_book: { Args: { p_book_id: string }; Returns: undefined }
    }
    Enums: {
      app_role: "user" | "author" | "moderator" | "admin" | "super_admin"
      book_status:
        | "draft"
        | "submitted"
        | "under_review"
        | "approved"
        | "rejected"
        | "unpublished"
      deposit_status:
        | "PENDING"
        | "APPROVED"
        | "REJECTED"
        | "SUCCESSFUL"
        | "FAILED"
        | "CANCELLED"
      report_status: "OPEN" | "REVIEWING" | "RESOLVED" | "DISMISSED"
      txn_status: "PENDING" | "COMPLETED" | "FAILED" | "REVERSED"
      txn_type:
        | "DEPOSIT"
        | "BOOK_PURCHASE"
        | "BOOK_REFUND"
        | "AUTHOR_EARNING"
        | "PLATFORM_FEE"
        | "WITHDRAWAL"
        | "REFERRAL_REWARD"
        | "ADJUSTMENT"
      withdrawal_status:
        | "REQUESTED"
        | "PROCESSING"
        | "APPROVED"
        | "COMPLETED"
        | "REJECTED"
        | "FAILED"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["user", "author", "moderator", "admin", "super_admin"],
      book_status: [
        "draft",
        "submitted",
        "under_review",
        "approved",
        "rejected",
        "unpublished",
      ],
      deposit_status: [
        "PENDING",
        "APPROVED",
        "REJECTED",
        "SUCCESSFUL",
        "FAILED",
        "CANCELLED",
      ],
      report_status: ["OPEN", "REVIEWING", "RESOLVED", "DISMISSED"],
      txn_status: ["PENDING", "COMPLETED", "FAILED", "REVERSED"],
      txn_type: [
        "DEPOSIT",
        "BOOK_PURCHASE",
        "BOOK_REFUND",
        "AUTHOR_EARNING",
        "PLATFORM_FEE",
        "WITHDRAWAL",
        "REFERRAL_REWARD",
        "ADJUSTMENT",
      ],
      withdrawal_status: [
        "REQUESTED",
        "PROCESSING",
        "APPROVED",
        "COMPLETED",
        "REJECTED",
        "FAILED",
      ],
    },
  },
} as const
