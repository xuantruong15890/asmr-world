/**
 * Database types for the Supabase client.
 * Matches supabase/migrations. After changing the database, regenerate with:
 *   npx supabase gen types typescript --project-id <your-project-ref> > src/types/database.ts
 */

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      account_settings: {
        Row: {
          id: string;
          account_type: Database["public"]["Enums"]["account_type"];
          birth_year: number;
          parent_consent: Database["public"]["Enums"]["consent_status"];
          watching_style: Database["public"]["Enums"]["watching_style"];
          sounds_enabled: boolean;
          premium_expires_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          account_type: Database["public"]["Enums"]["account_type"];
          birth_year: number;
          parent_consent?: Database["public"]["Enums"]["consent_status"];
          watching_style?: Database["public"]["Enums"]["watching_style"];
          sounds_enabled?: boolean;
          premium_expires_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          account_type?: Database["public"]["Enums"]["account_type"];
          birth_year?: number;
          parent_consent?: Database["public"]["Enums"]["consent_status"];
          watching_style?: Database["public"]["Enums"]["watching_style"];
          sounds_enabled?: boolean;
          premium_expires_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      blocks: {
        Row: {
          blocker_id: string;
          blocked_id: string;
          created_at: string;
        };
        Insert: {
          blocker_id: string;
          blocked_id: string;
          created_at?: string;
        };
        Update: {
          blocker_id?: string;
          blocked_id?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      board_pins: {
        Row: {
          board_id: string;
          post_id: string;
          created_at: string;
        };
        Insert: {
          board_id: string;
          post_id: string;
          created_at?: string;
        };
        Update: {
          board_id?: string;
          post_id?: string;
          created_at?: string;
        };
        Relationships: [
          { foreignKeyName: 'board_pins_post_id_fkey'; columns: ['post_id']; isOneToOne: false; referencedRelation: 'posts'; referencedColumns: ['id'] },
          { foreignKeyName: 'board_pins_board_id_fkey'; columns: ['board_id']; isOneToOne: false; referencedRelation: 'boards'; referencedColumns: ['id'] },
        ];
      };
      boards: {
        Row: {
          id: string;
          owner_id: string;
          name: string;
          is_private: boolean;
          offline_enabled: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          owner_id: string;
          name: string;
          is_private?: boolean;
          offline_enabled?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          owner_id?: string;
          name?: string;
          is_private?: boolean;
          offline_enabled?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      comment_presets: {
        Row: { key: string; body: string; sort_order: number };
        Insert: { key: string; body: string; sort_order?: number };
        Update: { key?: string; body?: string; sort_order?: number };
        Relationships: [];
      };
      moderators: {
        Row: { user_id: string; created_at: string };
        Insert: { user_id: string; created_at?: string };
        Update: { user_id?: string; created_at?: string };
        Relationships: [];
      };
      comments: {
        Row: {
          id: string;
          post_id: string;
          author_id: string;
          preset_key: string | null;
          body: string;
          status: Database["public"]["Enums"]["moderation_status"];
          hidden_by_reports: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          post_id: string;
          author_id: string;
          preset_key?: string | null;
          body: string;
          status?: Database["public"]["Enums"]["moderation_status"];
          hidden_by_reports?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          post_id?: string;
          author_id?: string;
          preset_key?: string | null;
          body?: string;
          status?: Database["public"]["Enums"]["moderation_status"];
          hidden_by_reports?: boolean;
          created_at?: string;
        };
        Relationships: [
          { foreignKeyName: 'comments_author_id_fkey'; columns: ['author_id']; isOneToOne: false; referencedRelation: 'profiles'; referencedColumns: ['id'] },
        ];
      };
      interests: {
        Row: {
          slug: string;
          label: string;
          sort_order: number;
        };
        Insert: {
          slug: string;
          label: string;
          sort_order?: number;
        };
        Update: {
          slug?: string;
          label?: string;
          sort_order?: number;
        };
        Relationships: [];
      };
      parental_consents: {
        Row: {
          child_id: string;
          parent_email: string;
          provider: string | null;
          verified_at: string | null;
          created_at: string;
        };
        Insert: {
          child_id: string;
          parent_email: string;
          provider?: string | null;
          verified_at?: string | null;
          created_at?: string;
        };
        Update: {
          child_id?: string;
          parent_email?: string;
          provider?: string | null;
          verified_at?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      post_ingredients: {
        Row: {
          id: string;
          post_id: string;
          position: number;
          name: string;
          amount: string | null;
        };
        Insert: {
          id?: string;
          post_id: string;
          position: number;
          name: string;
          amount?: string | null;
        };
        Update: {
          id?: string;
          post_id?: string;
          position?: number;
          name?: string;
          amount?: string | null;
        };
        Relationships: [];
      };
      post_interests: {
        Row: {
          post_id: string;
          interest_slug: string;
        };
        Insert: {
          post_id: string;
          interest_slug: string;
        };
        Update: {
          post_id?: string;
          interest_slug?: string;
        };
        Relationships: [];
      };
      post_steps: {
        Row: {
          id: string;
          post_id: string;
          position: number;
          body: string;
        };
        Insert: {
          id?: string;
          post_id: string;
          position: number;
          body: string;
        };
        Update: {
          id?: string;
          post_id?: string;
          position?: number;
          body?: string;
        };
        Relationships: [];
      };
      posts: {
        Row: {
          id: string;
          author_id: string;
          title: string;
          description: string | null;
          category: Database["public"]["Enums"]["pin_category"];
          video_path: string | null;
          cover_path: string | null;
          video_seconds: number | null;
          difficulty: Database["public"]["Enums"]["difficulty"];
          time_minutes: number | null;
          mess_level: number | null;
          tags: string[];
          status: Database["public"]["Enums"]["moderation_status"];
          rejection_reason: string | null;
          hidden_by_reports: boolean;
          approved_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          author_id: string;
          title: string;
          description?: string | null;
          category: Database["public"]["Enums"]["pin_category"];
          video_path?: string | null;
          cover_path?: string | null;
          video_seconds?: number | null;
          difficulty?: Database["public"]["Enums"]["difficulty"];
          time_minutes?: number | null;
          mess_level?: number | null;
          tags?: string[];
          status?: Database["public"]["Enums"]["moderation_status"];
          rejection_reason?: string | null;
          hidden_by_reports?: boolean;
          approved_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          author_id?: string;
          title?: string;
          description?: string | null;
          category?: Database["public"]["Enums"]["pin_category"];
          video_path?: string | null;
          cover_path?: string | null;
          video_seconds?: number | null;
          difficulty?: Database["public"]["Enums"]["difficulty"];
          time_minutes?: number | null;
          mess_level?: number | null;
          tags?: string[];
          status?: Database["public"]["Enums"]["moderation_status"];
          rejection_reason?: string | null;
          hidden_by_reports?: boolean;
          approved_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          { foreignKeyName: 'posts_author_id_fkey'; columns: ['author_id']; isOneToOne: false; referencedRelation: 'profiles'; referencedColumns: ['id'] },
        ];
      };
      profile_interests: {
        Row: {
          profile_id: string;
          interest_slug: string;
          created_at: string;
        };
        Insert: {
          profile_id: string;
          interest_slug: string;
          created_at?: string;
        };
        Update: {
          profile_id?: string;
          interest_slug?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          id: string;
          display_name: string;
          avatar: Json;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          display_name: string;
          avatar?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          display_name?: string;
          avatar?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      reactions: {
        Row: {
          post_id: string;
          user_id: string;
          kind: Database["public"]["Enums"]["reaction_kind"];
          created_at: string;
        };
        Insert: {
          post_id: string;
          user_id: string;
          kind: Database["public"]["Enums"]["reaction_kind"];
          created_at?: string;
        };
        Update: {
          post_id?: string;
          user_id?: string;
          kind?: Database["public"]["Enums"]["reaction_kind"];
          created_at?: string;
        };
        Relationships: [];
      };
      reports: {
        Row: {
          id: string;
          reporter_id: string;
          target_type: Database["public"]["Enums"]["report_target"];
          target_id: string;
          reason: Database["public"]["Enums"]["report_reason"];
          details: string | null;
          status: Database["public"]["Enums"]["report_status"];
          created_at: string;
          resolved_at: string | null;
        };
        Insert: {
          id?: string;
          reporter_id: string;
          target_type: Database["public"]["Enums"]["report_target"];
          target_id: string;
          reason: Database["public"]["Enums"]["report_reason"];
          details?: string | null;
          status?: Database["public"]["Enums"]["report_status"];
          created_at?: string;
          resolved_at?: string | null;
        };
        Update: {
          id?: string;
          reporter_id?: string;
          target_type?: Database["public"]["Enums"]["report_target"];
          target_id?: string;
          reason?: Database["public"]["Enums"]["report_reason"];
          details?: string | null;
          status?: Database["public"]["Enums"]["report_status"];
          created_at?: string;
          resolved_at?: string | null;
        };
        Relationships: [];
      };
    };
    Views: { [_ in never]: never };
    Functions: {
      can_participate: { Args: Record<PropertyKey, never>; Returns: boolean };
      is_kid: { Args: Record<PropertyKey, never>; Returns: boolean };
      is_blocked: { Args: { other: string }; Returns: boolean };
      can_view_post: { Args: { p_post_id: string }; Returns: boolean };
      owns_post: { Args: { p_post_id: string }; Returns: boolean };
      owns_board: { Args: { p_board_id: string }; Returns: boolean };
      is_moderator: { Args: Record<PropertyKey, never>; Returns: boolean };
      moderate_post: {
        Args: { p_post_id: string; p_status: Database['public']['Enums']['moderation_status']; p_reason?: string | null };
        Returns: undefined;
      };
      moderate_comment: {
        Args: { p_comment_id: string; p_status: Database['public']['Enums']['moderation_status'] };
        Returns: undefined;
      };
      is_guest: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      request_parent_consent: {
        Args: { p_parent_email?: string | null };
        Returns: Database['public']['Enums']['consent_status'];
      };
      feed_for_you: {
        Args: { p_category?: Database['public']['Enums']['pin_category'] | null; p_limit?: number; p_offset?: number };
        Returns: Database['public']['Tables']['posts']['Row'][];
        SetofOptions: { from: '*'; to: 'posts'; isOneToOne: false; isSetofReturn: true };
      };
      search_posts: {
        Args: { p_query: string; p_limit?: number; p_offset?: number };
        Returns: Database['public']['Tables']['posts']['Row'][];
        SetofOptions: { from: '*'; to: 'posts'; isOneToOne: false; isSetofReturn: true };
      };
      public_feed: {
        Args: { p_category?: Database['public']['Enums']['pin_category'] | null; p_limit?: number; p_offset?: number };
        Returns: {
          id: string;
          title: string;
          description: string | null;
          category: Database['public']['Enums']['pin_category'];
          video_path: string | null;
          cover_path: string | null;
          video_seconds: number | null;
          difficulty: Database['public']['Enums']['difficulty'];
          time_minutes: number | null;
          mess_level: number | null;
          tags: string[];
          created_at: string;
          author_name: string | null;
        }[];
      };
      public_pin: { Args: { p_post_id: string }; Returns: Json };
      is_published_media: { Args: { p_name: string }; Returns: boolean };
      popular_tags: { Args: { p_limit?: number }; Returns: { tag: string; uses: number }[] };
      resolve_report: { Args: { p_report_id: string; p_action: 'remove' | 'keep' }; Returns: undefined };
      open_reports: {
        Args: Record<PropertyKey, never>;
        Returns: {
          report_id: string;
          target_type: Database['public']['Enums']['report_target'];
          target_id: string;
          report_count: number;
          reasons: string[];
          details: string[];
          first_reported_at: string;
          preview: string | null;
          author_name: string | null;
        }[];
      };
    };
    Enums: {
      account_type: 'kid' | 'teen';
      consent_status: 'not_needed' | 'pending' | 'approved' | 'revoked';
      difficulty: 'easy' | 'medium' | 'hard';
      moderation_status: 'pending' | 'approved' | 'rejected' | 'removed';
      pin_category: 'slime' | 'squishy' | 'asmr' | 'other';
      reaction_kind: 'heart' | 'sparkle' | 'made_it';
      report_reason: 'unsafe' | 'mean_or_bullying' | 'personal_info' | 'spam' | 'not_slime_or_asmr' | 'other';
      report_status: 'open' | 'actioned' | 'dismissed';
      report_target: 'post' | 'comment' | 'profile';
      watching_style: 'quick' | 'step_by_step';
    };
    CompositeTypes: { [_ in never]: never };
  };
};

type PublicSchema = Database['public'];
export type Tables<T extends keyof PublicSchema['Tables']> = PublicSchema['Tables'][T]['Row'];
export type TablesInsert<T extends keyof PublicSchema['Tables']> = PublicSchema['Tables'][T]['Insert'];
export type TablesUpdate<T extends keyof PublicSchema['Tables']> = PublicSchema['Tables'][T]['Update'];
export type Enums<T extends keyof PublicSchema['Enums']> = PublicSchema['Enums'][T];

