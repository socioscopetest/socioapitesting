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
