import type { Match } from "@/types";

const HOME_LIMIT = 60;
// Results arrive once a day, so a match from last night may still wait for its score.
const RESULT_GRACE_MS = 36 * 3_600_000;

/** Drops matches whose kick-off passed without a result, for example cups the data source does not cover. */
export const withoutMissingResults = (matches: Match[], now = Date.now()) =>
  matches.filter((match) => match.status !== "SCHEDULED" || Date.parse(match.kickoffAt) > now - RESULT_GRACE_MS);

/** Live matches, the next upcoming ones and the latest results: enough for the home page without sending the whole season. */
export function homeMatches(matches: Match[], now = Date.now()) {
  const known = withoutMissingResults(matches, now), byTime = (a: Match, b: Match) => Date.parse(a.kickoffAt) - Date.parse(b.kickoffAt);
  const pick = (status: Match["status"]) => known.filter((match) => match.status === status).sort(byTime);
  return [...pick("LIVE"), ...pick("SCHEDULED").slice(0, HOME_LIMIT), ...pick("FINISHED").slice(-HOME_LIMIT)];
}
