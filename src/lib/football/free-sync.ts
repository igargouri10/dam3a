import "server-only";
import { competitions } from "@/lib/competitions";
import type { ProviderFixture } from "@/types";
import { finalScore, FootballDataClient, footballDataCodes, roundName } from "./football-data";
import { findStoredMatch, linkTeams, type StoredMatch, type StoredTeam } from "./match-link";
import { adminRpc, adminSelect, persistFixtures } from "./sync";

type TeamRow = { provider_id: string; name: string; short_name: string | null; logo_url: string | null };
type MatchRow = { provider_id: string; kickoff_at: string; status: string; home: TeamRow; away: TeamRow };
const LOOKAHEAD_DAYS = 60;
const message = (error: unknown) => (error instanceof Error ? error.message : "sync failed");
async function inBatches<T>(items: T[], run: (item: T) => Promise<unknown>) {
  for (let index = 0; index < items.length; index += 8) await Promise.all(items.slice(index, index + 8).map(run));
}

export const usesFreeProvider = () => Boolean(process.env.FOOTBALL_DATA_KEY);

/** Daily sync from football-data.org. With dryRun it reads and compares, but writes nothing. */
export async function runFreeSync({ now = new Date(), dryRun = false } = {}) {
  const client = new FootballDataClient();
  const summary = { source: "football-data.org", dryRun, competitions: 0, finalized: 0, rescheduled: 0, added: 0, standingsSaved: 0, scoreConflicts: [] as string[], unlinkedTeams: [] as string[], errors: [] as string[] };
  for (const competition of competitions) {
    const code = footballDataCodes[competition.providerId];
    if (!code) continue;
    try {
      const rows = await adminSelect<MatchRow & { home_score: number | null; away_score: number | null }>(
        "matches?select=provider_id,kickoff_at,status,home_score,away_score,competitions!inner(provider_id,season),home:teams!matches_home_team_id_fkey(provider_id,name,short_name,logo_url),away:teams!matches_away_team_id_fkey(provider_id,name,short_name,logo_url)" +
        `&competitions.provider_id=eq.${competition.providerId}&competitions.season=eq.${competition.seasonYear}&order=provider_id`);
      const teamRows = new Map(rows.flatMap((row) => [row.home, row.away]).map((team) => [team.provider_id, team]));
      const storedTeams: StoredTeam[] = [...teamRows.values()].map((team) => ({ id: team.provider_id, name: team.name }));
      const stored: StoredMatch[] = rows.map((row) => ({ providerId: row.provider_id, kickoffAt: row.kickoff_at, status: row.status, homeId: row.home.provider_id, awayId: row.away.provider_id }));
      const scores = new Map(rows.map((row) => [row.provider_id, row]));

      const incoming = (await client.getMatches(code, competition.seasonYear)).filter((match) => roundName(match));
      const { links, unlinked } = linkTeams([...new Map(incoming.flatMap((match) => [match.homeTeam, match.awayTeam]).map((team) => [team.id, team])).values()], storedTeams);
      summary.unlinkedTeams.push(...unlinked.map((name) => `${competition.slug}: ${name}`));

      const team = (id: string): ProviderFixture["home"] => {
        const row = teamRows.get(id)!;
        return { id, name: row.name, shortName: row.short_name ?? row.name.slice(0, 3).toUpperCase(), color: "#16342b", ...(row.logo_url ? { logoUrl: row.logo_url } : {}) };
      };
      const save: ProviderFixture[] = [], finish: { providerId: string; score: { home: number; away: number } }[] = [];
      const horizon = now.getTime() + LOOKAHEAD_DAYS * 86_400_000;
      for (const match of incoming) {
        const home = links.get(match.homeTeam.id ?? -1), away = links.get(match.awayTeam.id ?? -1);
        if (!home || !away) continue;
        const score = finalScore(match), existing = findStoredMatch(match, home.id, away.id, stored);
        if (existing?.status === "FINISHED") {
          const saved = scores.get(existing.providerId)!;
          if (score && (saved.home_score !== score.home || saved.away_score !== score.away)) summary.scoreConflicts.push(`${home.name} - ${away.name}: saved ${saved.home_score}-${saved.away_score}, provider ${score.home}-${score.away}`);
          continue;
        }
        // Only TIMED and played matches have a confirmed kick-off time.
        const timed = match.status === "TIMED" || score !== null;
        const moved = existing !== null && timed && Date.parse(existing.kickoffAt) !== Date.parse(match.utcDate);
        const isNew = existing === null && (score !== null || (timed && Date.parse(match.utcDate) > now.getTime() && Date.parse(match.utcDate) <= horizon));
        const providerId = existing?.providerId ?? `fd-${match.id}`;
        if (moved || isNew) {
          save.push({ id: providerId, providerId, competitionProviderId: competition.providerId, competition: competition.name, season: competition.seasonYear, round: roundName(match)!, kickoffAt: new Date(match.utcDate).toISOString(), status: "SCHEDULED", home: team(home.id), away: team(away.id), venue: "Venue TBC" });
          if (isNew) summary.added++; else summary.rescheduled++;
        }
        if (score) finish.push({ providerId, score });
      }
      const table = await client.getTable(code, competition.seasonYear);
      const standings = table.flatMap((row) => {
        const linked = links.get(row.team.id ?? -1);
        if (!linked) return [];
        return [{ group: "Overall", rank: row.position, team: team(linked.id), played: row.playedGames, won: row.won, drawn: row.draw, lost: row.lost, goalsFor: row.goalsFor, goalsAgainst: row.goalsAgainst, goalDifference: row.goalDifference, points: row.points, form: row.form ?? null }];
      });
      if (!dryRun) {
        await persistFixtures(save);
        // No scorers, cards, corners or shots on the free plan: only score-based picks can be settled.
        await inBatches(finish, ({ providerId, score }) => adminRpc("finalize_match_predictions", { fixture_provider_id: providerId, outcome: { homeScore: score.home, awayScore: score.away }, evaluation_version: 1 }));
      }
      summary.finalized += finish.length;
      // The database replaces the whole table, so a partial one must not be saved.
      if (standings.length && standings.length === table.length) summary.standingsSaved += dryRun ? standings.length : await adminRpc<number>("sync_provider_standings", { competition_provider_id: competition.providerId, competition_season: competition.seasonYear, standing_rows: standings });
      else summary.errors.push(`${competition.slug}: table not saved, ${standings.length} of ${table.length} clubs linked`);
      summary.competitions++;
    } catch (error) { summary.errors.push(`${competition.slug}: ${message(error)}`); }
  }
  return summary;
}
