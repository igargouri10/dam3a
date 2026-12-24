// Pure helpers behind the interface animations, kept free of the DOM so they can be tested.

export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  const next = [...list];
  if (from < 0 || from >= list.length || to < 0 || to >= list.length || from === to) return next;
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

/** Slot whose centre is closest to the dragged row's centre. */
export function nearestIndex(centres: readonly number[], centre: number): number {
  let best = 0;
  centres.forEach((value, index) => { if (Math.abs(value - centre) < Math.abs(centres[best] - centre)) best = index; });
  return best;
}

/** How far row `index` moves to make room while the row from `from` hovers over slot `over`. */
export function neighbourShift(tops: readonly number[], index: number, from: number, over: number): number {
  if (index > from && index <= over) return tops[index - 1] - tops[index];
  if (index < from && index >= over) return tops[index + 1] - tops[index];
  return 0;
}

export type Move = { id: string; via: "key" | "drag"; before: string[] };

/** Consecutive arrow-key steps of one row count as a single move, so one undo takes it all the way back. */
export function recordMove(history: readonly Move[], move: Move): Move[] {
  const last = history.at(-1);
  if (last && move.via === "key" && last.via === "key" && last.id === move.id) return [...history];
  return [...history, move];
}

/**
 * Start offset for tab content. Panels sit side by side on an imaginary track, `distance` apart:
 * going forwards the new one comes from the right. `currentX` is where the content is right now,
 * so reversing halfway carries on from the same point on the track.
 */
export function slideStart(from: number, to: number, currentX: number, distance: number): number {
  if (from === to) return currentX;
  const start = Math.sign(to - from) * distance + currentX;
  return Math.max(-distance, Math.min(distance, start));
}

/** Pull towards the pointer, limited to `limit` pixels. `offset` is the pointer's distance from the centre. */
export function magneticPull(offset: number, limit: number, strength = 0.25): number {
  return Math.max(-limit, Math.min(limit, offset * strength));
}

/** Ease-out cubic between two figures; `progress` runs from 0 to 1. */
export function countAt(from: number, to: number, progress: number): number {
  if (progress >= 1) return to;
  return from + (to - from) * (1 - (1 - Math.max(0, progress)) ** 3);
}
