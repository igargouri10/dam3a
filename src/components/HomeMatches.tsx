"use client";

import { useState } from "react";
import Link from "next/link";
import type { Match } from "@/types";
import { MatchCard } from "@/components/MatchCard";
import { SlidePanel, TabIndicator } from "@/components/motion";

const tabs = ["All matches", "My picks", "Completed"] as const;

export function HomeMatches({ matches, demo }: { matches: Match[]; demo: boolean }) {
  const [index, setIndex] = useState(0);
  const live = matches.filter((match) => match.status === "LIVE"), upcoming = matches.filter((match) => match.status === "SCHEDULED");
  const completed = matches.filter((match) => match.status === "FINISHED").sort((a, b) => b.kickoffAt.localeCompare(a.kickoffAt));
  return <>
    <div className="tabs home-tabs" role="group" aria-label="Matches">{tabs.map((label, position) => <button type="button" className={position === index ? "tab active" : "tab"} aria-pressed={position === index} onClick={() => setIndex(position)} key={label}>{label}</button>)}<TabIndicator active={tabs[index]} /></div>
    {demo && <div className="data-banner">Preview fixtures shown · Live database fixtures will replace these automatically.</div>}
    <SlidePanel index={index}>
      {index === 0 && <>
        {live.length > 0 && <><div className="section-head"><h2>Live now</h2><span>Scores refresh automatically</span></div><div className="match-grid">{live.map((match) => <MatchCard match={match} key={match.id} />)}</div></>}
        <div className="section-head"><h2>Coming up</h2><span>{upcoming.length} matches available</span></div><div className="match-grid">{upcoming.map((match) => <MatchCard match={match} key={match.id} />)}</div>
      </>}
      {index === 1 && <div className="empty"><h2>Your picks</h2><p>Every match call and season forecast you submit is kept in one place.</p><Link className="save" href="/my-predictions">Open my picks</Link></div>}
      {index === 2 && (completed.length ? <><div className="section-head"><h2>Completed</h2><span>{completed.length} matches played</span></div><div className="match-grid">{completed.map((match) => <MatchCard match={match} key={match.id} />)}</div></> : <div className="empty">No completed matches yet.</div>)}
    </SlidePanel>
  </>;
}
