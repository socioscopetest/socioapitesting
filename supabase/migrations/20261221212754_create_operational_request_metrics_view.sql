create or replace view public.operational_request_metrics
with (security_invoker = true)
as
select
  user_id,
  provider,
  count(*)::bigint as total_requests,
  count(*) filter (where status = 'completed')::bigint as successful,
  count(*) filter (where status in ('failed','timeout','rejected'))::bigint as failed,
  count(*) filter (where status in ('queued','processing'))::bigint as in_progress,
  coalesce(sum(credits_used), 0)::numeric as credits_used,
  coalesce(sum(input_tokens), 0)::bigint as input_tokens,
  coalesce(sum(output_tokens), 0)::bigint as output_tokens,
  coalesce(sum(result_count), 0)::bigint as result_count,
  avg(duration_ms) filter (where duration_ms is not null) as average_duration_ms
from public.api_request_activity
where started_at >= now() - interval '30 days'
group by user_id, provider;

revoke all on public.operational_request_metrics from anon;
grant select on public.operational_request_metrics to authenticated;
