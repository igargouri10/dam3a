import { afterEach, describe, expect, it, vi } from "vitest";
import { finalScore, FootballDataClient, roundName, type FootballDataMatch } from "../src/lib/football/football-data";
import { findStoredMatch, linkTeams } from "../src/lib/football/match-link";
import { homeMatches, withoutMissingResults } from "../src/lib/data/match-window";
import type { Match } from "../src/types";
import names from "./fixtures-league-names.json";

const team = (id: number, name: string, shortName?: string) => ({ id, name, shortName });
const match = (over: Partial<FootballDataMatch> = {}): FootballDataMatch => ({ id: 1, utcDate: "2026-12-19T15:00:00Z", status: "FINISHED", matchday: 17, stage: "REGULAR_SEASON", homeTeam: team(1, "A"), awayTeam: team(2, "B"), score: { duration: "REGULAR", fullTime: { home: 2, away: 1 } }, ...over });

describe("football-data.org scores", () => {
  it("uses the full-time score", () => expect(finalScore(match())).toEqual({ home: 2, away: 1 }));
  it("removes shootout goals", () => expect(finalScore(match({ score: { duration: "PENALTY_SHOOTOUT", fullTime: { home: 7, away: 6 }, penalties: { home: 6, away: 5 } } }))).toEqual({ home: 1, away: 1 }));
  it("gives no score before the end", () => expect(finalScore(match({ status: "IN_PLAY" }))).toBeNull());
  it("maps rounds to the stored wording and skips qualifying", () => {
    expect(roundName(match())).toBe("Regular Season - 17");
    expect(roundName(match({ stage: "LEAGUE_STAGE", matchday: 6 }))).toBe("League Stage - 6");
    expect(roundName(match({ stage: "QUALIFICATION_ROUND_1" }))).toBeNull();
  });
});

describe("linking clubs", () => {
  // Expected pairs for names that share no exact form.
  const known: Record<string, string> = { "FC Internazionale Milano": "Inter", "Olympique Lyonnais": "Lyon", "Stade Rennais FC 1901": "Rennes", "ES Troyes AC": "Estac Troyes", "Racing Club de Lens": "Lens", "RCD Espanyol de Barcelona": "Espanyol", "FC Barcelona": "Barcelona", "Manchester United FC": "Manchester United", "Manchester City FC": "Manchester City", "Real Madrid CF": "Real Madrid", "Club Atlético de Madrid": "Atletico Madrid", "Paris FC": "Paris FC", "Paris Saint-Germain FC": "Paris Saint Germain", "AC Milan": "AC Milan" };
  it.each(Object.entries(names))("links every club of league %s", (_, { provider, stored }) => {
    const { links, unlinked } = linkTeams(provider.map((name, index) => team(index, name)), stored.map((name) => ({ id: name, name })));
    expect(unlinked).toEqual([]);
    expect(new Set([...links.values()].map((item) => item.id)).size).toBe(stored.length);
    provider.forEach((name, index) => { if (known[name]) expect(links.get(index)?.name).toBe(known[name]); });
  });
  it("links a club by a three-letter name", () => expect(linkTeams([team(1, "PAE AEK", "AEK")], [{ id: "1", name: "AEK Athens FC" }, { id: "2", name: "PSV Eindhoven" }]).links.get(1)?.id).toBe("1"));
  it("leaves an ambiguous club unlinked", () => expect(linkTeams([team(1, "Manchester")], [{ id: "1", name: "Manchester United" }, { id: "2", name: "Manchester City" }]).unlinked).toEqual(["Manchester"]));
});

describe("linking matches", () => {
  const stored = [{ providerId: "9", kickoffAt: "2026-10-10T14:00:00Z", status: "SCHEDULED", homeId: "h", awayId: "a" }];
  it("finds a postponed league match", () => expect(findStoredMatch(match(), "h", "a", stored)?.providerId).toBe("9"));
  it("does not mix up home and away", () => expect(findStoredMatch(match(), "a", "h", stored)).toBeNull());
  it("keeps a later cup meeting separate", () => expect(findStoredMatch(match({ stage: "LAST_16" }), "h", "a", stored)).toBeNull());
});

describe("match window", () => {
  const now = Date.parse("2026-12-23T12:00:00Z");
  const row = (id: string, status: Match["status"], kickoffAt: string) => ({ id, status, kickoffAt }) as Match;
  it("hides old matches without a result and keeps recent ones", () => {
    const kept = withoutMissingResults([row("old", "SCHEDULED", "2026-09-13T13:00:00Z"), row("last night", "SCHEDULED", "2026-12-22T20:00:00Z"), row("done", "FINISHED", "2026-09-13T13:00:00Z")], now);
    expect(kept.map((item) => item.id)).toEqual(["last night", "done"]);
  });
  it("sends the nearest 60 upcoming and latest 60 finished", () => {
    const day = (n: number) => new Date(now + n * 86_400_000).toISOString();
    const all = Array.from({ length: 200 }, (_, i) => [row(`u${i}`, "SCHEDULED", day(i + 1)), row(`f${i}`, "FINISHED", day(-i - 1))]).flat();
    const result = homeMatches(all, now);
    expect(result).toHaveLength(120);
    expect(result.some((item) => item.id === "u0") && result.some((item) => item.id === "f0")).toBe(true);
    expect(result.some((item) => item.id === "u60" || item.id === "f60")).toBe(false);
  });
});

describe("client", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("fails clearly without a key", () => expect(new FootballDataClient("", 0).getMatches("PL", 2026)).rejects.toThrow("not configured"));
  it("reports a refused request", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 429 })));
    await expect(new FootballDataClient("test", 0).getMatches("PL", 2026)).rejects.toThrow("429");
  });
});
