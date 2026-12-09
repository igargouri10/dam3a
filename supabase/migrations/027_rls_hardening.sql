-- RLS hardening. Idempotent; safe to re-run.
-- Audit of app code: the app only reaches these tables through SECURITY DEFINER
-- RPCs (run as the table owner, which bypasses RLS) and service-role RPCs. No
-- client code reads them directly via PostgREST, so no public-read policy is
-- needed. With RLS enabled and no policy, anon/authenticated get zero rows.

alter table public.prediction_results enable row level security;
alter table public.match_events enable row level security;
alter table public.match_statistics enable row level security;
alter table public.players enable row level security;

drop policy if exists "prediction results read" on public.prediction_results;
drop policy if exists "match events readable" on public.match_events;
drop policy if exists "match statistics readable" on public.match_statistics;
drop policy if exists "players readable" on public.players;

-- Defence in depth: no direct table access for API roles at all.
revoke all on public.prediction_results from anon, authenticated;
revoke all on public.match_events from anon, authenticated;
revoke all on public.match_statistics from anon, authenticated;
revoke all on public.players from anon, authenticated;

-- profiles PII: the "profiles readable" policy (using true) exposed every column
-- to anyone. Limit column-level SELECT to non-PII columns. Owner reads of
-- full_name/age/preferred_team/language/theme go through get_my_profile()
-- (SECURITY DEFINER), and writes through update_my_profile() (UPDATE privilege
-- is untouched). The leaderboard RPC is SECURITY DEFINER and reads username only.
revoke select on public.profiles from anon, authenticated;
grant select (id, username, avatar_url, created_at) on public.profiles to anon, authenticated;

notify pgrst, 'reload schema';
