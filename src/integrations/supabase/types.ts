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
    PostgrestVersion: "14.18"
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
      custom_tool_content_analyses: {
        Row: {
          ai_model: string
          category: string
          confidence: string
          created_at: string
          format: string
          id: string
          limitation_note: string
          manual_category: string | null
          manual_format: string | null
          original_id: string | null
          original_text: string
          platform: string
          published_at: string | null
          reason: string
          source_search_id: string
          source_url: string | null
          summary: string
          supporting_excerpt: string
          topic: string
          updated_at: string
          user_id: string
          verification_status: string
        }
        Insert: {
          ai_model?: string
          category: string
          confidence: string
          created_at?: string
          format: string
          id?: string
          limitation_note?: string
          manual_category?: string | null
          manual_format?: string | null
          original_id?: string | null
          original_text: string
          platform: string
          published_at?: string | null
          reason?: string
          source_search_id: string
          source_url?: string | null
          summary?: string
          supporting_excerpt?: string
          topic?: string
          updated_at?: string
          user_id: string
          verification_status?: string
        }
        Update: {
          ai_model?: string
          category?: string
          confidence?: string
          created_at?: string
          format?: string
          id?: string
          limitation_note?: string
          manual_category?: string | null
          manual_format?: string | null
          original_id?: string | null
          original_text?: string
          platform?: string
          published_at?: string | null
          reason?: string
          source_search_id?: string
          source_url?: string | null
          summary?: string
          supporting_excerpt?: string
          topic?: string
          updated_at?: string
          user_id?: string
          verification_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "custom_tool_analysis_source_fk"
            columns: ["source_search_id"]
            isOneToOne: false
            referencedRelation: "monitoring_searches"
            referencedColumns: ["id"]
          },
        ]
      }
      custom_tool_research_settings: {
        Row: {
          created_at: string
          excluded_account_types: NonNullable<Json>
          issue_categories: NonNullable<Json>
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          excluded_account_types?: NonNullable<Json>
          issue_categories?: NonNullable<Json>
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          excluded_account_types?: NonNullable<Json>
          issue_categories?: NonNullable<Json>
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
          platforms: string[]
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
          platforms?: string[]
          source_search_ids?: string[]
          subject: string
          subject_type?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          analysis_config?: NonNullable<Json>
          created_at?: string
          description?: string
          id?: string
          name?: string
          platforms?: string[]
          source_search_ids?: string[]
          subject?: string
          subject_type?: string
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
          http_status: number
          id: string
          params_json: NonNullable<Json>
          platform: string
          response_json: NonNullable<Json>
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
          params_json?: NonNullable<Json>
          platform: string
          response_json: NonNullable<Json>
          result_count?: number
          user_id: string
        }
        Update: {
          action?: string
          created_at?: string
          credits_used?: number | null
          http_status?: number
          id?: string
          params_json?: NonNullable<Json>
          platform?: string
          response_json?: NonNullable<Json>
          result_count?: number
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
