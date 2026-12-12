import { NextResponse } from "next/server";
import { getAnalyticsCatalog, getFootballAnalytics } from "@/lib/data/football-analytics";

// Cap how many ids a single request may fan out over, so an unauthenticated
// caller cannot drive a huge `= any(array)` join by sending thousands of ids.
const MAX_IDS = 50;
const isDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value);

const list = (value: string | null) =>
  (value?.split(",").map((item) => item.trim()).filter(Boolean) ?? []).slice(0, MAX_IDS);

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    if (url.searchParams.get("catalog") === "1") return NextResponse.json(await getAnalyticsCatalog());

    const competitions = list(url.searchParams.get("competitions"));
    const teams = list(url.searchParams.get("teams"));
    const players = list(url.searchParams.get("players"));
    const seasons = list(url.searchParams.get("seasons")).map(Number).filter(Number.isInteger);
    const from = url.searchParams.get("from");
    const to = url.searchParams.get("to");
    const matchLimit = Number(url.searchParams.get("matchLimit"));
    const recentLimit = Math.min(20, Math.max(1, Number(url.searchParams.get("limit") ?? 5))) || 5;

    return NextResponse.json(
      await getFootballAnalytics({
        competitions: competitions.length ? competitions : ["2"],
        ...(teams.length ? { teams } : {}),
        ...(players.length ? { players } : {}),
        ...(seasons.length ? { seasons } : {}),
        ...(from && isDate(from) ? { from } : {}),
        ...(to && isDate(to) ? { to } : {}),
        recentLimit,
        ...(Number.isInteger(matchLimit) && matchLimit > 0
          ? { matchLimit: Math.min(500, matchLimit) }
          : {}),
      }),
    );
  } catch {
    return NextResponse.json({ error: "Analytics request failed" }, { status: 400 });
  }
}
