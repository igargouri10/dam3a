# DAM3A automated football-data sync

## Free data source

When `FOOTBALL_DATA_KEY` is set, both cron jobs use the free plan of [football-data.org](https://www.football-data.org) instead of API-Football.

- Covered: Premier League, La Liga, Serie A, Bundesliga, Ligue 1 and the Champions League from the league phase on. Fixtures, final scores and league tables, once a day.
- Not covered: domestic cups, live scores, lineups, scorers, cards, corners, shots and player statistics. Fantasy points and player analytics therefore do not update. Predictions that need this data are not settled as won; corner and shot picks are voided.
- Existing rows keep their API-Football ids. Clubs are linked by name and matches by club pair (`src/lib/football/match-link.ts`). New matches get ids starting with `fd-`. Clubs that cannot be linked are listed under `unlinkedTeams` in the job result, and their matches are skipped.
- A finished match is never overwritten. Differences are listed under `scoreConflicts`.

With the free source, `/api/cron/catalog?dryRun=1` reports what would change without writing.

Remove `FOOTBALL_DATA_KEY` to return to API-Football. Matches added with `fd-` ids would then appear twice and must be removed first.

## Production schedules

- `/api/cron/matches`: daily at 04:00 UTC on the Vercel Hobby fallback. Change this to `*/3 * * * *` after upgrading the Vercel project to Pro. It fetches configured live competitions, refreshes events and team/player statistics, syncs nearby lineups, finalizes completed predictions, and recalculates Fantasy gameweeks.
- `/api/cron/catalog`: daily at 03:17 UTC. Refreshes a rolling fixture window from two days ago through sixty days ahead. Team membership is refreshed each Sunday.

Both routes require `Authorization: Bearer $CRON_SECRET`. Vercel supplies this header to configured Cron Jobs.

## Quota protection

API-Football response limit headers are captured in each job result. Optional calls stop when fewer than 150 daily requests remain. With no live matches, the live job uses 480 requests per day; detailed calls are made only for currently live fixtures.

## Deployment

1. Run `supabase/migrations/022_automated_fantasy_scoring.sql` in the Supabase SQL Editor.
2. Deploy the current project to Vercel so the updated `vercel.json` schedules are registered.
3. Confirm `API_FOOTBALL_KEY`, `API_FOOTBALL_BASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SYNC_SECRET`, and `CRON_SECRET` exist in the Vercel Production environment.
4. Inspect Vercel Cron Jobs and Runtime Logs after deployment.

## Manual verification

```powershell
$cronSecret = ((Get-Content .env.local | Where-Object { $_ -match '^CRON_SECRET=' }) -replace '^CRON_SECRET=', '').Trim()
$headers = @{ Authorization = "Bearer $cronSecret" }

Invoke-RestMethod -Method Get -Uri "https://football-prediction-platform-live.vercel.app/api/cron/catalog" -Headers $headers
Invoke-RestMethod -Method Get -Uri "https://football-prediction-platform-live.vercel.app/api/cron/matches" -Headers $headers
```

The response includes the latest API-Football quota values and any per-fixture errors.
