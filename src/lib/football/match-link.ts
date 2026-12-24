import type { FootballDataMatch, FootballDataTeam } from "./football-data";

// football-data.org uses its own ids and club names. The database is keyed by
// API-Football ids, so clubs are linked by name and matches by club pair.
export type StoredTeam = { id: string; name: string };
export type StoredMatch = { providerId: string; kickoffAt: string; status: string; homeId: string; awayId: string };

const aliases: Record<string, string> = { "fc internazionale milano": "inter", "olympique lyonnais": "lyon", "stade rennais fc 1901": "rennes", "sporting clube de portugal": "sporting cp" };
const filler = new Set("fc cf afc ac acf as sc ssc ss us rc cd ca ud rcd sv vfb vfl tsg fsv es estac bc cfc fk sk kv club clube racing de futbol calcio the and bsc ogc osc sco aj hac stade balompie borussia real olympique deportivo".split(" "));
const generic = new Set(["united", "city", "town", "madrid", "milano", "milan", "saint", "athletic", "atletico"]);
const ascii = (name: string) => name.replace(/ø/g, "o").replace(/Ø/g, "O").replace(/ß/g, "ss").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
function tokens(name: string) {
  const plain = ascii(name), words = (aliases[plain] ?? plain).match(/[a-z0-9]+/g) ?? [];
  const kept = words.filter((word) => !filler.has(word) && !/^\d+$/.test(word));
  return kept.length ? kept : words;
}

/** Links provider clubs to stored clubs. Exact names go first; anything ambiguous stays unlinked. */
export function linkTeams(incoming: FootballDataTeam[], stored: StoredTeam[]) {
  const links = new Map<number, StoredTeam>();
  const open = new Map(incoming.flatMap((team) => team.id !== null && team.name ? [[team.id, team] as const] : []));
  const free = new Map(stored.map((team) => [team.id, team]));
  const rules: ((a: string[], b: string[]) => boolean)[] = [
    (a, b) => a.join(" ") === b.join(" "),
    (a, b) => a.every((word) => b.includes(word)) || b.every((word) => a.includes(word)),
    (a, b) => a.some((word) => word.length > 2 && !generic.has(word) && b.includes(word)),
  ];
  for (const rule of rules) {
    const matches = (team: FootballDataTeam, item: StoredTeam) =>
      [team.name, team.shortName].some((name) => name && rule(tokens(name), tokens(item.name)));
    const found = [...open.values()].flatMap((team) => {
      const options = [...free.values()].filter((item) => matches(team, item));
      if (options.length !== 1) return [];
      return [...open.values()].filter((other) => matches(other, options[0])).length === 1 ? [[team, options[0]] as const] : [];
    });
    for (const [team, item] of found) { links.set(team.id!, item); open.delete(team.id!); free.delete(item.id); }
  }
  return { links, unlinked: [...open.values()].map((team) => team.name!) };
}

/** Finds the stored match with the same home and away club, closest in time. */
export function findStoredMatch(match: FootballDataMatch, homeId: string, awayId: string, stored: StoredMatch[]) {
  // A league pair meets once per season at each ground, so a postponed match may move by months.
  const maxDays = match.stage === "REGULAR_SEASON" ? 400 : 21;
  const distance = (item: StoredMatch) => Math.abs(Date.parse(item.kickoffAt) - Date.parse(match.utcDate)) / 86_400_000;
  return stored.filter((item) => item.homeId === homeId && item.awayId === awayId && distance(item) <= maxDays).sort((a, b) => distance(a) - distance(b))[0] ?? null;
}
