import { describe, expect, it } from 'vitest';
import { evaluateKolAccount, type KolFilter } from './kol-evaluation';
const filter:KolFilter={min_followers:10000,min_avg_likes:100,min_avg_comments:10,min_views:1000,min_engagement_rate:1,min_posts:20,active_within_days:30,require_original_content:false,excluded_account_types:[]};
describe('KOL account qualification',()=>{
 it('qualifies a profile only when its returned metrics meet configured thresholds',()=>{
  const result=evaluateKolAccount('instagram',{username:'akun_kol',full_name:'Akun KOL',followers:50000,avg_likes:600,avg_comments:50,engagement_rate:1.3,posts_count:80,last_active_at:'2026-12-20T00:00:00Z'},filter,new Date('2026-12-21T00:00:00Z'));
  expect(result.status).toBe('KANDIDAT_KOL');expect(result.passed).toBe(true);expect(result.reasons.some(x=>x.includes('Followers: memenuhi'))).toBe(true);
 });
 it('does not treat missing SocioAPI metrics as zero or fabricate an average from lifetime likes',()=>{
  const result=evaluateKolAccount('instagram',{username:'data_minim',followers:50000,likes:900000},filter,new Date('2026-12-21T00:00:00Z'));
  expect(result.status).toBe('PERLU_VERIFIKASI');expect(result.metrics.avg_likes).toBeNull();expect(result.missing_metrics).toContain('likes');expect(result.reasons.some(x=>x.includes('tidak tersedia'))).toBe(true);
 });
 it('rejects low engagement and records the reason',()=>{
  const result=evaluateKolAccount('instagram',{username:'engagement_rendah',followers:100000,avg_likes:50,avg_comments:5,engagement_rate:0.05,posts_count:100,last_active_at:'2026-12-20T00:00:00Z'},filter,new Date('2026-12-21T00:00:00Z'));
  expect(result.status).toBe('ENGAGEMENT_RENDAH');expect(result.passed).toBe(false);expect(result.reasons.some(x=>x.includes('Engagement rate'))).toBe(true);
 });
 it('applies views threshold on TikTok but not as a mandatory metric on Instagram',()=>{
  const account={username:'creator',followers:50000,avg_likes:500,avg_comments:50,engagement_rate:1.1,posts_count:60,last_active_at:'2026-12-20T00:00:00Z'};
  expect(evaluateKolAccount('tiktok',account,filter,new Date('2026-12-21T00:00:00Z')).missing_metrics).toContain('views');
  expect(evaluateKolAccount('instagram',account,filter,new Date('2026-12-21T00:00:00Z')).status).toBe('KANDIDAT_KOL');
 });
 it('classifies smaller but highly engaged profiles as micro/niche KOLs',()=>{
  const result=evaluateKolAccount('instagram',{username:'niche_creator',followers:5000,avg_likes:250,avg_comments:50,engagement_rate:6,posts_count:40,last_active_at:'2026-12-20T00:00:00Z'},filter,new Date('2026-12-21T00:00:00Z'));
  expect(result.status).toBe('MICRO_NICHE_KOL');expect(result.passed).toBe(true);
 });
 it('requires an explicit original-content indicator only when configured',()=>{
  const result=evaluateKolAccount('instagram',{username:'originality_unknown',followers:50000,avg_likes:500,avg_comments:50,engagement_rate:1.1,posts_count:60,last_active_at:'2026-12-20T00:00:00Z'}, {...filter,require_original_content:true},new Date('2026-12-21T00:00:00Z'));
  expect(result.status).toBe('PERLU_VERIFIKASI');expect(result.missing_metrics).toContain('originality');
 });
});
