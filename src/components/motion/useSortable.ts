"use client";

import { useEffect, useRef, useState, type PointerEvent, type RefObject } from "react";
import { nearestIndex, neighbourShift } from "@/lib/motion";

type Drag = { id: string; from: number; over: number };

/**
 * Pointer dragging for one vertical list whose rows carry `data-flip-id`. While dragging, rows only move with
 * `translate`, so the order in the page stays put until the drop; FlipGroup then settles every row from where it is.
 */
export function useSortable(list: RefObject<HTMLElement | null>, onDrop: (id: string, from: number, to: number) => void) {
  const [drag, setDrag] = useState<Drag | null>(null), stop = useRef<(() => void) | null>(null);
  useEffect(() => () => stop.current?.(), []);

  function start(event: PointerEvent<HTMLElement>, id: string) {
    if (event.button !== 0 || !event.isPrimary || stop.current) return;
    const rows = [...list.current!.querySelectorAll<HTMLElement>("[data-flip-id]")], from = rows.findIndex((row) => row.dataset.flipId === id), row = rows[from];
    if (!row) return;
    const tops = rows.map((item) => item.offsetTop), centres = rows.map((item) => item.offsetTop + item.offsetHeight / 2);
    const pointer = event.pointerId, startY = event.clientY + window.scrollY;
    let y = event.clientY, over = from, lifted = false, held = 0, frame = 0;

    const lift = () => {
      lifted = true;
      // Grabbing a row that is still settling: keep it where it is on screen.
      held = row.getBoundingClientRect().top - list.current!.getBoundingClientRect().top - tops[from];
      for (const animation of row.getAnimations()) if (animation.id === "flip") animation.cancel();
      setDrag({ id, from, over });
      frame = requestAnimationFrame(scroll);
    };
    const place = () => {
      const travel = y + window.scrollY - startY + held;
      const offset = Math.max(tops[0] - tops[from] - 12, Math.min(tops[tops.length - 1] - tops[from] + 12, travel));
      row.style.translate = `0 ${offset}px`;
      const next = nearestIndex(centres, centres[from] + offset);
      if (next === over) return;
      over = next;
      rows.forEach((item, index) => { if (item !== row) item.style.translate = `0 ${neighbourShift(tops, index, from, over)}px`; });
      setDrag({ id, from, over });
    };
    const scroll = () => {
      const edge = 110, speed = y < edge ? y - edge : y > window.innerHeight - edge ? y - window.innerHeight + edge : 0;
      if (speed) { window.scrollBy(0, speed / 8); place(); }
      frame = requestAnimationFrame(scroll);
    };
    const move = (next: globalThis.PointerEvent) => {
      if (next.pointerId !== pointer) return;
      y = next.clientY;
      if (!lifted && Math.abs(y + window.scrollY - startY) < 4) return;
      if (!lifted) lift();
      place();
    };
    const finish = (to: number) => {
      stop.current?.();
      if (!lifted) return;
      setDrag(null);
      onDrop(id, from, to);
    };
    const up = (next: globalThis.PointerEvent) => { if (next.pointerId === pointer) finish(over); };
    const cancel = (next: globalThis.PointerEvent) => { if (next.pointerId === pointer) finish(from); };
    const escape = (next: KeyboardEvent) => { if (next.key === "Escape") finish(from); };
    stop.current = () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", cancel); window.removeEventListener("keydown", escape);
      stop.current = null;
    };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", cancel); window.addEventListener("keydown", escape);
  }

  return { drag, start };
}
