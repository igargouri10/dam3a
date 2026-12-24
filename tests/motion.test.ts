import { describe, expect, it } from "vitest";
import { countAt, magneticPull, moveItem, nearestIndex, neighbourShift, recordMove, slideStart, type Move } from "../src/lib/motion";

describe("reordering", () => {
  const clubs = ["ars", "che", "liv", "mci"];
  it("moves a row down and up without touching the original", () => {
    expect(moveItem(clubs, 0, 2)).toEqual(["che", "liv", "ars", "mci"]);
    expect(moveItem(clubs, 3, 1)).toEqual(["ars", "mci", "che", "liv"]);
    expect(clubs).toEqual(["ars", "che", "liv", "mci"]);
  });
  it("ignores positions outside the list", () => {
    expect(moveItem(clubs, 0, 4)).toEqual(clubs);
    expect(moveItem(clubs, -1, 2)).toEqual(clubs);
  });
  it("shows neighbours where they land after the drop", () => {
    const tops = [0, 40, 80, 120];
    for (const [from, over] of [[0, 2], [3, 1], [1, 1]]) {
      const shown = clubs.map((club, index) => ({ club, top: index === from ? tops[over] : tops[index] + neighbourShift(tops, index, from, over) })).sort((a, b) => a.top - b.top);
      expect(shown.map((row) => row.club)).toEqual(moveItem(clubs, from, over));
    }
  });
  it("picks the slot closest to the dragged row", () => {
    expect(nearestIndex([20, 60, 100], 75)).toBe(1);
    expect(nearestIndex([20, 60, 100], 85)).toBe(2);
    expect(nearestIndex([20, 60, 100], -50)).toBe(0);
  });
});

describe("undo history", () => {
  const step = (id: string, via: Move["via"], before: string[]): Move => ({ id, via, before });
  it("treats arrow-key steps of one club as a single move", () => {
    const history = [step("a", "key", ["a", "b", "c"]), step("a", "key", ["b", "a", "c"])].reduce(recordMove, [] as Move[]);
    expect(history).toHaveLength(1);
    expect(history[0].before).toEqual(["a", "b", "c"]);
  });
  it("keeps drags and other clubs apart", () => {
    const history = [step("a", "drag", ["1"]), step("a", "drag", ["2"]), step("a", "key", ["3"]), step("b", "key", ["4"])].reduce(recordMove, [] as Move[]);
    expect(history.map((move) => move.before[0])).toEqual(["1", "2", "3", "4"]);
  });
});

describe("motion figures", () => {
  it("brings later tabs in from the right and earlier ones from the left", () => {
    expect(slideStart(0, 1, 0, 32)).toBe(32);
    expect(slideStart(2, 0, 0, 32)).toBe(-32);
  });
  it("carries on from the same point when a slide is reversed", () => {
    expect(slideStart(1, 0, 20, 32)).toBe(-12);
    expect(slideStart(0, 1, -12, 32)).toBe(20);
  });
  it("limits the magnetic pull", () => {
    expect(magneticPull(8, 6)).toBe(2);
    expect(magneticPull(-400, 6)).toBe(-6);
  });
  it("counts from the old value and ends exactly on the new one", () => {
    expect(countAt(10, 20, 0)).toBe(10);
    expect(countAt(10, 20, 0.5)).toBeGreaterThan(15);
    expect(countAt(0.1, 0.3, 1)).toBe(0.3);
  });
});
