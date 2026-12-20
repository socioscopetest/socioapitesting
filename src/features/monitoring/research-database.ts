import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database, Json } from '@/integrations/supabase/types';

// Contracts from the committed research migrations, kept separate from generated types.
type AnalysisRow = {
  id: string; user_id: string; source_search_id: string; platform: string;
  original_id: string | null; source_url: string | null; published_at: string | null;
  original_text: string; category: string; format: string; topic: string; summary: string;
  reason: string; supporting_excerpt: string; confidence: string; verification_status: string;
  limitation_note: string; manual_category: string | null; manual_format: string | null;
  ai_model: string; created_at: string; updated_at: string;
};
type SettingsRow = { user_id: string; issue_categories: Json; excluded_account_types: Json; created_at: string; updated_at: string };
type ResearchDatabase = Omit<Database, 'public'> & {
  public: Omit<Database['public'], 'Tables'> & { Tables: Database['public']['Tables'] & {
    custom_tool_content_analyses: { Row: AnalysisRow; Insert: Pick<AnalysisRow, 'user_id' | 'source_search_id' | 'platform' | 'original_text' | 'category' | 'format' | 'confidence'> & Partial<AnalysisRow>; Update: Partial<AnalysisRow>; Relationships: [] };
    custom_tool_research_settings: { Row: SettingsRow; Insert: Pick<SettingsRow, 'user_id'> & Partial<SettingsRow>; Update: Partial<SettingsRow>; Relationships: [] };
  } };
};

export function researchClient(client: SupabaseClient<Database>): SupabaseClient<ResearchDatabase> {
  return client as unknown as SupabaseClient<ResearchDatabase>;
}
