import { z } from "zod";

// Client for football-data.org v4. The free plan covers these six competitions
// with fixtures, final scores and league tables. It has no cups, live scores,
// lineups, cards, scorers or player statistics.
export const footballDataCodes: Record<string, string> = { "39": "PL", "2": "CL", "140": "PD", "135": "SA", "61": "FL1", "78": "BL1" };

// The free plan allows 10 requests per minute.
const REQUEST_SPACING_MS = 6500;

const TeamSchema = z.object({ id: z.number().int().nullable(), name: z.string().nullable(), shortName: z.string().nullish() });
export type FootballDataTeam = z.infer<typeof TeamSchema>;
const GoalsSchema = z.object({ home: z.number().int().nullable(), away: z.number().int().nullable() });
const MatchSchema = z.object({
  id: z.number().int().positive(),
  utcDate: z.string().datetime({ offset: true }),
  status: z.string(),
  matchday: z.number().int().nullish(),
  stage: z.string(),
  homeTeam: TeamSchema,
  awayTeam: TeamSchema,
  score: z.object({ duration: z.string().nullish(), fullTime: GoalsSchema, penalties: GoalsSchema.nullish() }),
});
export type FootballDataMatch = z.infer<typeof MatchSchema>;
const RowSchema = z.object({
  position: z.number().int(), team: TeamSchema, playedGames: z.number().int(), form: z.string().nullish(),
  won: z.number().int(), draw: z.number().int(), lost: z.number().int(), points: z.number().int(),
  goalsFor: z.number().int(), goalsAgainst: z.number().int(), goalDifference: z.number().int(),
});
export type FootballDataRow = z.infer<typeof RowSchema>;
const MatchesSchema = z.object({ matches: z.array(MatchSchema) });
const StandingsSchema = z.object({ standings: z.array(z.object({ type: z.string(), table: z.array(RowSchema) })) });

/** Score after normal or extra time. The provider adds shootout goals to fullTime, so take them out. */
export function finalScore(match: FootballDataMatch): { home: number; away: number } | null {
  const { fullTime, penalties, duration } = match.score;
  if (match.status !== "FINISHED" && match.status !== "AWARDED") return null;
  if (fullTime.home === null || fullTime.away === null) return null;
  if (duration !== "PENALTY_SHOOTOUT") return { home: fullTime.home, away: fullTime.away };
  if (penalties?.home == null || penalties.away == null) return null;
  return { home: fullTime.home - penalties.home, away: fullTime.away - penalties.away };
}

const knockoutRounds: Record<string, string> = { PLAYOFFS: "Knockout Round Play-offs", LAST_16: "Round of 16", QUARTER_FINALS: "Quarter-finals", SEMI_FINALS: "Semi-finals", FINAL: "Final" };
/** Round name in the wording the database already uses, or null for stages the app does not track. */
export function roundName(match: FootballDataMatch): string | null {
  if (match.stage === "REGULAR_SEASON") return match.matchday ? `Regular Season - ${match.matchday}` : null;
  if (match.stage === "LEAGUE_STAGE") return match.matchday ? `League Stage - ${match.matchday}` : null;
  return knockoutRounds[match.stage] ?? null;
}

export class FootballDataClient {
  private lastRequest = 0;
  constructor(private apiKey = process.env.FOOTBALL_DATA_KEY, private spacing = REQUEST_SPACING_MS) {}
  private async request(path: string): Promise<unknown> {
    if (!this.apiKey) throw new Error("FOOTBALL_DATA_KEY is not configured");
    const wait = this.lastRequest + this.spacing - Date.now();
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    this.lastRequest = Date.now();
    const response = await fetch(`https://api.football-data.org/v4${path}`, { headers: { "X-Auth-Token": this.apiKey }, cache: "no-store" });
    if (!response.ok) throw new Error(`football-data.org returned ${response.status}`);
    return response.json();
  }
  async getMatches(code: string, season: number) { return MatchesSchema.parse(await this.request(`/competitions/${code}/matches?season=${season}`)).matches; }
  async getTable(code: string, season: number) {
    return StandingsSchema.parse(await this.request(`/competitions/${code}/standings?season=${season}`)).standings.find((item) => item.type === "TOTAL")?.table ?? [];
  }
}
