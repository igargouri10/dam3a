-- Lock down direct writes to `predictions`. Idempotent; safe to re-run.
--
-- Predictions are saved only through submit_predictions(jsonb), which migration
-- 024 converted to SECURITY DEFINER (it runs as the table owner and so bypasses
-- RLS). The direct INSERT/UPDATE RLS policies restored in migration 009 are no
-- longer needed by any app code (the predictions API route calls the RPC only).
--
-- Left in place, those policies let any signed-in user POST/PATCH straight to
-- /rest/v1/predictions with the public anon key, skipping every check the RPC
-- performs:
--   * writing a malformed value_json (e.g. a non-numeric score) makes
--     finalize_match_predictions cast-fail, rolling back the whole finalize
--     transaction so NOBODY on that match is ever scored (scoring-poison DoS);
--   * setting status directly or skipping the enabled/lock/player-option checks.
--
-- Dropping the write policies and revoking the table privileges closes that path
-- while leaving the SELECT policy ("own predictions read") untouched, so users
-- still read their own predictions and the SECURITY DEFINER RPC still writes.

drop policy if exists "own predictions insert" on public.predictions;
drop policy if exists "own predictions update before kickoff" on public.predictions;

revoke insert, update, delete on public.predictions from anon, authenticated;
