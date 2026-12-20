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

export type KolFilterRow = { user_id:string; platform:string; min_followers:number; min_avg_likes:number; min_avg_comments:number; min_views:number; min_engagement_rate:number; min_posts:number; active_within_days:number; require_original_content:boolean; excluded_account_types:Json; updated_at:string };
export type KolCandidateRow = { id:string; user_id:string; platform:string; account_key:string; username:string|null; display_name:string|null; profile_url:string|null; avatar_url:string|null; followers:number|null; following:number|null; avg_likes:number|null; avg_comments:number|null; views:number|null; engagement_rate:number|null; post_count:number|null; last_active_at:string|null; account_type:string|null; qualification_status:string; passed:boolean; reasons:Json; missing_metrics:Json; metrics_json:Json; source_search_id:string|null; first_seen_at:string; last_seen_at:string; updated_at:string };
export type KolDatabase = Omit<ResearchDatabase,'public'> & { public: Omit<ResearchDatabase['public'],'Tables'> & { Tables: ResearchDatabase['public']['Tables'] & {
  custom_tool_kol_filters:{Row:KolFilterRow;Insert:Partial<KolFilterRow>&Pick<KolFilterRow,'user_id'|'platform'>;Update:Partial<KolFilterRow>;Relationships:[]};
  custom_tool_kol_candidates:{Row:KolCandidateRow;Insert:Partial<KolCandidateRow>&Pick<KolCandidateRow,'user_id'|'platform'|'account_key'|'qualification_status'|'passed'>;Update:Partial<KolCandidateRow>;Relationships:[]};
} } };
