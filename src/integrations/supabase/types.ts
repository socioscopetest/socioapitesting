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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      apify_digest_articles: {
        Row: {
          created_at: string
          dedupe_key: string
          environment: string
          google_news_url: string | null
          guid: string | null
          id: string
          image_url: string | null
          last_seen_at: string
          published_at: string | null
          publisher_url: string | null
          query_id: string | null
          raw: NonNullable<Json>
          run_id: string | null
          seen_count: number
          source: string | null
          source_url: string | null
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          dedupe_key: string
          environment?: string
          google_news_url?: string | null
          guid?: string | null
          id?: string
          image_url?: string | null
          last_seen_at?: string
          published_at?: string | null
          publisher_url?: string | null
          query_id?: string | null
          raw?: NonNullable<Json>
          run_id?: string | null
          seen_count?: number
          source?: string | null
          source_url?: string | null
          title?: string
          user_id: string
        }
        Update: {
          created_at?: string
          dedupe_key?: string
          environment?: string
          google_news_url?: string | null
          guid?: string | null
          id?: string
          image_url?: string | null
          last_seen_at?: string
          published_at?: string | null
          publisher_url?: string | null
          query_id?: string | null
          raw?: NonNullable<Json>
          run_id?: string | null
          seen_count?: number
          source?: string | null
          source_url?: string | null
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "apify_digest_articles_query_id_fkey"
            columns: ["query_id"]
            isOneToOne: false
            referencedRelation: "apify_digest_queries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "apify_digest_articles_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "apify_digest_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      apify_digest_cluster_articles: {
        Row: {
          article_id: string
          assigned_by: string
          cluster_id: string
          created_at: string
          environment: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          article_id: string
          assigned_by?: string
          cluster_id: string
          created_at?: string
          environment: string
          user_id: string
        }
        Update: {
          article_id?: string
          assigned_by?: string
          cluster_id?: string
          created_at?: string
          environment?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "apify_digest_cluster_articles_article_id_environment_fkey"
            columns: ["article_id", "environment"]
            isOneToOne: false
            referencedRelation: "apify_digest_articles"
            referencedColumns: ["id", "environment"]
          },
          {
            foreignKeyName: "apify_digest_cluster_articles_cluster_id_environment_fkey"
            columns: ["cluster_id", "environment"]
            isOneToOne: false
            referencedRelation: "apify_digest_clusters"
            referencedColumns: ["id", "environment"]
          },
        ]
      }
      apify_digest_clusters: {
        Row: {
          created_at: string
          environment: string
          id: string
          keywords: string[]
          method: string
          name: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          environment?: string
          id?: string
          keywords?: string[]
          method?: string
          name: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          environment?: string
          id?: string
          keywords?: string[]
          method?: string
          name?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      apify_digest_queries: {
        Row: {
          category: string
          created_at: string
          expression: string
          id: string
          production_enabled: boolean
          query_key: string
          rationale: string
          status: string
          subtopic: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          expression: string
          id?: string
          production_enabled?: boolean
          query_key: string
          rationale?: string
          status?: string
          subtopic: string
          updated_at?: string
          user_id: string
        }
        Update: {
          category?: string
          created_at?: string
          expression?: string
          id?: string
          production_enabled?: boolean
          query_key?: string
          rationale?: string
          status?: string
          subtopic?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      apify_digest_query_validations: {
        Row: {
          created_at: string
          expression: string
          from_status: string | null
          id: string
          note: string
          query_id: string
          to_status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expression: string
          from_status?: string | null
          id?: string
          note?: string
          query_id: string
          to_status: string
          user_id: string
        }
        Update: {
          created_at?: string
          expression?: string
          from_status?: string | null
          id?: string
          note?: string
          query_id?: string
          to_status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "apify_digest_query_validations_query_id_fkey"
            columns: ["query_id"]
            isOneToOne: false
            referencedRelation: "apify_digest_queries"
            referencedColumns: ["id"]
          },
        ]
      }
      apify_digest_runs: {
        Row: {
          actor_id: string
          actor_name: string
          apify_run_id: string | null
          cost_usd: number | null
          created_at: string
          dataset_id: string | null
          duplicate_count: number
          environment: string
          error_message: string | null
          finished_at: string | null
          id: string
          imported_at: string | null
          input: NonNullable<Json>
          inserted_count: number
          item_count: number
          query_id: string | null
          started_at: string | null
          stats: NonNullable<Json>
          status: string
          status_message: string | null
          updated_at: string
          usage: NonNullable<Json>
          user_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          actor_name: string
          apify_run_id?: string | null
          cost_usd?: number | null
          created_at?: string
          dataset_id?: string | null
          duplicate_count?: number
          environment?: string
          error_message?: string | null
          finished_at?: string | null
          id?: string
          imported_at?: string | null
          input?: NonNullable<Json>
          inserted_count?: number
          item_count?: number
          query_id?: string | null
          started_at?: string | null
          stats?: NonNullable<Json>
          status?: string
          status_message?: string | null
          updated_at?: string
          usage?: NonNullable<Json>
          user_id: string
        }
        Update: {
          actor_id?: string
          actor_name?: string
          apify_run_id?: string | null
          cost_usd?: number | null
          created_at?: string
          dataset_id?: string | null
          duplicate_count?: number
          environment?: string
          error_message?: string | null
          finished_at?: string | null
          id?: string
          imported_at?: string | null
          input?: NonNullable<Json>
          inserted_count?: number
          item_count?: number
          query_id?: string | null
          started_at?: string | null
          stats?: NonNullable<Json>
          status?: string
          status_message?: string | null
          updated_at?: string
          usage?: NonNullable<Json>
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "apify_digest_runs_query_id_fkey"
            columns: ["query_id"]
            isOneToOne: false
            referencedRelation: "apify_digest_queries"
            referencedColumns: ["id"]
          },
        ]
      }
      apify_digest_settings: {
        Row: {
          created_at: string
          default_max_items: number
          fetch_article_details: boolean
          fetch_article_page: boolean
          id: string
          production_unlocked: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          default_max_items?: number
          fetch_article_details?: boolean
          fetch_article_page?: boolean
          id?: string
          production_unlocked?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          default_max_items?: number
          fetch_article_details?: boolean
          fetch_article_page?: boolean
          id?: string
          production_unlocked?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      custom_tool_runs: {
        Row: {
          completed_at: string | null
          created_at: string
          credits_used: number
          custom_tool_id: string
          error_message: string | null
          id: string
          platforms: string[]
          request_config: NonNullable<Json>
          result_summary: NonNullable<Json>
          source_search_ids: string[]
          started_at: string
          status: string
          total_results: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          credits_used?: number
          custom_tool_id: string
          error_message?: string | null
          id?: string
          platforms?: string[]
          request_config?: NonNullable<Json>
          result_summary?: NonNullable<Json>
          source_search_ids?: string[]
          started_at?: string
          status?: string
          total_results?: number
          user_id: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          credits_used?: number
          custom_tool_id?: string
          error_message?: string | null
          id?: string
          platforms?: string[]
          request_config?: NonNullable<Json>
          result_summary?: NonNullable<Json>
          source_search_ids?: string[]
          started_at?: string
          status?: string
          total_results?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "custom_tool_runs_custom_tool_id_fkey"
            columns: ["custom_tool_id"]
            isOneToOne: false
            referencedRelation: "custom_tools"
            referencedColumns: ["id"]
          },
        ]
      }
      custom_tools: {
        Row: {
          analysis_config: NonNullable<Json>
          created_at: string
          description: string
          id: string
          name: string
          platforms: NonNullable<Json>
          source_search_ids: string[]
          subject: string
          subject_type: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          analysis_config?: NonNullable<Json>
          created_at?: string
          description?: string
          id?: string
          name: string
          platforms?: NonNullable<Json>
          source_search_ids?: string[]
          subject: string
          subject_type: string
          updated_at?: string
          user_id: string
        }
        Update: {
          analysis_config?: NonNullable<Json>
          created_at?: string
          description?: string
          id?: string
          name?: string
          platforms?: NonNullable<Json>
          source_search_ids?: string[]
          subject?: string
          subject_type?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      digest_query_validations: {
        Row: {
          activation_status: string
          api_status: string | null
          billing_after: number | null
          billing_before: number | null
          billing_delta: number | null
          category: string
          created_at: string
          credits_reported: number | null
          http_status: number | null
          id: string
          query_expression: string
          query_id: string
          relevance_decision: string
          relevance_notes: string | null
          result_count: number
          sample_articles: NonNullable<Json>
          subtopic: string
          user_id: string
          window_end: string
          window_start: string
        }
        ComputedFields: never
        Insert: {
          activation_status?: string
          api_status?: string | null
          billing_after?: number | null
          billing_before?: number | null
          billing_delta?: number | null
          category: string
          created_at?: string
          credits_reported?: number | null
          http_status?: number | null
          id?: string
          query_expression: string
          query_id: string
          relevance_decision?: string
          relevance_notes?: string | null
          result_count?: number
          sample_articles?: NonNullable<Json>
          subtopic: string
          user_id: string
          window_end: string
          window_start: string
        }
        Update: {
          activation_status?: string
          api_status?: string | null
          billing_after?: number | null
          billing_before?: number | null
          billing_delta?: number | null
          category?: string
          created_at?: string
          credits_reported?: number | null
          http_status?: number | null
          id?: string
          query_expression?: string
          query_id?: string
          relevance_decision?: string
          relevance_notes?: string | null
          result_count?: number
          sample_articles?: NonNullable<Json>
          subtopic?: string
          user_id?: string
          window_end?: string
          window_start?: string
        }
        Relationships: []
      }
      google_news_business_articles: {
        Row: {
          article_type: string
          article_url: string
          card_id: string
          created_at: string
          id: string
          image_url: string | null
          is_edited: boolean
          original_image_url: string | null
          original_published_at: string | null
          original_publisher: string | null
          original_title: string | null
          original_url: string | null
          position: number
          published_at: string | null
          publisher: string | null
          snapshot_id: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          article_type: string
          article_url: string
          card_id: string
          created_at?: string
          id?: string
          image_url?: string | null
          is_edited?: boolean
          original_image_url?: string | null
          original_published_at?: string | null
          original_publisher?: string | null
          original_title?: string | null
          original_url?: string | null
          position: number
          published_at?: string | null
          publisher?: string | null
          snapshot_id: string
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          article_type?: string
          article_url?: string
          card_id?: string
          created_at?: string
          id?: string
          image_url?: string | null
          is_edited?: boolean
          original_image_url?: string | null
          original_published_at?: string | null
          original_publisher?: string | null
          original_title?: string | null
          original_url?: string | null
          position?: number
          published_at?: string | null
          publisher?: string | null
          snapshot_id?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "google_news_business_articles_card_fk"
            columns: ["card_id", "snapshot_id", "user_id"]
            isOneToOne: false
            referencedRelation: "google_news_business_cards"
            referencedColumns: ["id", "snapshot_id", "user_id"]
          },
        ]
      }
      google_news_business_cards: {
        Row: {
          card_order: number
          created_at: string
          google_cluster_id: string | null
          google_cluster_url: string | null
          id: string
          lead_original_title: string | null
          snapshot_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          card_order: number
          created_at?: string
          google_cluster_id?: string | null
          google_cluster_url?: string | null
          id?: string
          lead_original_title?: string | null
          snapshot_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          card_order?: number
          created_at?: string
          google_cluster_id?: string | null
          google_cluster_url?: string | null
          id?: string
          lead_original_title?: string | null
          snapshot_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "google_news_business_cards_snapshot_id_fkey"
            columns: ["snapshot_id"]
            isOneToOne: false
            referencedRelation: "google_news_business_snapshots"
            referencedColumns: ["id"]
          },
        ]
      }
      google_news_business_snapshots: {
        Row: {
          category_name: string
          created_at: string
          extraction_metadata: NonNullable<Json>
          fetched_at: string
          id: string
          source_name: string
          source_url: string
          status: string
          total_cards: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category_name?: string
          created_at?: string
          extraction_metadata?: NonNullable<Json>
          fetched_at?: string
          id?: string
          source_name?: string
          source_url: string
          status?: string
          total_cards?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          category_name?: string
          created_at?: string
          extraction_metadata?: NonNullable<Json>
          fetched_at?: string
          id?: string
          source_name?: string
          source_url?: string
          status?: string
          total_cards?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      instagram_searches: {
        Row: {
          action: string
          created_at: string
          credits_used: number | null
          http_status: number
          id: string
          params_json: string
          response_json: string
          result_count: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          credits_used?: number | null
          http_status: number
          id?: string
          params_json: string
          response_json: string
          result_count?: number
          user_id: string
        }
        Update: {
          action?: string
          created_at?: string
          credits_used?: number | null
          http_status?: number
          id?: string
          params_json?: string
          response_json?: string
          result_count?: number
          user_id?: string
        }
        Relationships: []
      }
      monitoring_searches: {
        Row: {
          action: string
          created_at: string
          credits_used: number | null
          error_message: string | null
          http_status: number
          id: string
          job_id: string | null
          params_json: NonNullable<Json>
          platform: string
          response_json: NonNullable<Json>
          result_count: number
          sync_status: string
          synced_at: string | null
          updated_at: string
          upstream_platform: string | null
          upstream_username: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          credits_used?: number | null
          error_message?: string | null
          http_status: number
          id?: string
          job_id?: string | null
          params_json?: NonNullable<Json>
          platform: string
          response_json: NonNullable<Json>
          result_count?: number
          sync_status?: string
          synced_at?: string | null
          updated_at?: string
          upstream_platform?: string | null
          upstream_username?: string | null
          user_id: string
        }
        Update: {
          action?: string
          created_at?: string
          credits_used?: number | null
          error_message?: string | null
          http_status?: number
          id?: string
          job_id?: string | null
          params_json?: NonNullable<Json>
          platform?: string
          response_json?: NonNullable<Json>
          result_count?: number
          sync_status?: string
          synced_at?: string | null
          updated_at?: string
          upstream_platform?: string | null
          upstream_username?: string | null
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          email: string | null
          full_name: string | null
          id: string
          preferences: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          id: string
          preferences?: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          preferences?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const
