import { describe, expect, it } from "vitest";
import { chartGeometry, melbourneToday } from "@/lib/domain";
import {
  applyNutritionOp,
  draftTotal,
  draftValid,
  EMPTY_NUTRITION,
  historyStart,
  isDate,
  loggedTime,
  parseBodyWeight,
  parseCalories,
  parseNutritionOp,
  summarizeWeek,
  weekDays,
  type FoodEntry,
} from "@/lib/nutrition";

function food(date: string, calories: number, patch: Partial<FoodEntry> = {}): FoodEntry {
  return {
    id: crypto.randomUUID(),
    date,
    name: "Toast",
    portion: null,
    calories,
    source: "manual",
    createdAt: `${date}T01:00:00.000Z`,
    ...patch,
  };
}

describe("day boundaries", () => {
  it("rolls the food day over at Melbourne midnight, in and out of daylight saving", () => {
    expect(melbourneToday(new Date("2026-12-29T12:59:00Z"))).toBe("2026-12-29");
    expect(melbourneToday(new Date("2026-12-29T13:00:00Z"))).toBe("2026-12-30");
    expect(melbourneToday(new Date("2026-07-01T13:59:00Z"))).toBe("2026-07-01");
    expect(melbourneToday(new Date("2026-07-01T14:00:00Z"))).toBe("2026-07-02");
  });

  it("runs weeks Monday to Sunday, across a year end", () => {
    const week = ["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03"];
    expect(weekDays("2026-12-28")).toEqual(week);
    expect(weekDays("2027-01-03")).toEqual(week);
  });

  it("starts the history on a Monday so the oldest week is whole", () => {
    const start = historyStart("2026-12-29");
    expect(weekDays(start)[0]).toBe(start);
  });

  it("shows a time only for food logged on its own day", () => {
    expect(loggedTime(food("2026-12-29", 1, { createdAt: "2026-12-28T21:30:00.000Z" }))).toMatch(/^8:30/);
    expect(loggedTime(food("2026-12-28", 1, { createdAt: "2026-12-29T02:00:00.000Z" }))).toBeNull();
  });
});

describe("week summary", () => {
  it("totals each day and averages only logged days", () => {
    const week = summarizeWeek(
      [
        food("2026-12-27", 9999),
        food("2026-12-28", 1500),
        food("2026-12-28", 501),
        food("2026-12-30", 1000),
      ],
      "2026-12-29",
    );
    expect(week.days.map((day) => day.calories)).toEqual([2001, 0, 1000, 0, 0, 0, 0]);
    expect(week).toMatchObject({ total: 3001, loggedDays: 2, average: 1501 });
  });

  it("counts a zero-calorie day as logged, and has no average for an empty week", () => {
    expect(summarizeWeek([food("2026-12-29", 0)], "2026-12-29").average).toBe(0);
    expect(summarizeWeek([], "2026-12-29").average).toBeNull();
  });
});

describe("input", () => {
  it("reads calories and weights, and refuses the rest", () => {
    expect(parseCalories(" 420 ")).toBe(420);
    for (const raw of ["", "-1", "1.5", "10001", "1e3", "abc"]) expect(parseCalories(raw)).toBeNull();
    expect(parseBodyWeight("81,45")).toBe(81.45);
    expect(parseBodyWeight("81.")).toBe(81);
    for (const raw of ["", ".", "19", "401", "80kg"]) expect(parseBodyWeight(raw)).toBeNull();
    expect(isDate("2026-02-29")).toBe(false);
    expect(isDate("2028-02-29")).toBe(true);
  });

  it("only allows saving complete drafts", () => {
    const draft = { key: "a", name: "Toast", portion: "", calories: "120" };
    expect(draftValid(draft)).toBe(true);
    expect(draftValid({ ...draft, name: "  " })).toBe(false);
    expect(draftValid({ ...draft, calories: "" })).toBe(false);
    expect(draftTotal([draft, { ...draft, calories: "x" }])).toBe(120);
  });

  it("checks edits before they reach the database", () => {
    const entry = food("2026-12-29", 100);
    const save = (patch: object) => parseNutritionOp({ kind: "save-foods", foods: [{ ...entry, ...patch }] });
    expect(save({ name: "  Toast " })).toEqual({ kind: "save-foods", foods: [entry] });
    for (const bad of [
      { id: "1" },
      { name: "" },
      { name: "x".repeat(121) },
      { calories: -1 },
      { calories: 1.5 },
      { calories: "100" },
      { date: "2026-02-30" },
      { source: "other" },
      { createdAt: "soon" },
    ]) {
      expect(save(bad)).toBeNull();
    }
    expect(parseNutritionOp({ kind: "save-foods", foods: [] })).toBeNull();
    expect(parseNutritionOp({ kind: "save-foods", foods: Array(21).fill(entry) })).toBeNull();
    expect(parseNutritionOp({ kind: "save-weight", date: "2026-12-29", weight: 5 })).toBeNull();
    expect(parseNutritionOp({ kind: "set-target", target: null })).toEqual({ kind: "set-target", target: null });
    expect(parseNutritionOp({ kind: "set-target" })).toBeNull();
    expect(parseNutritionOp({ kind: "drop" })).toBeNull();
    expect(parseNutritionOp(null)).toBeNull();
  });
});

describe("edits", () => {
  it("adds, changes, moves and deletes food", () => {
    const entry = food("2026-12-29", 100);
    let state = applyNutritionOp(EMPTY_NUTRITION, { kind: "save-foods", foods: [entry] });
    state = applyNutritionOp(state, {
      kind: "save-foods",
      foods: [{ ...entry, calories: 150, date: "2026-12-28" }],
    });
    expect(state.foods).toEqual([{ ...entry, calories: 150, date: "2026-12-28" }]);
    expect(applyNutritionOp(state, { kind: "delete-food", id: entry.id }).foods).toEqual([]);
  });

  it("keeps one weight a day, in date order", () => {
    let state = EMPTY_NUTRITION;
    for (const [date, weight] of [["2026-12-29", 80], ["2026-12-01", 82], ["2026-12-29", 79.5]] as const) {
      state = applyNutritionOp(state, { kind: "save-weight", date, weight });
    }
    expect(state.weights).toEqual([
      { date: "2026-12-01", weight: 82 },
      { date: "2026-12-29", weight: 79.5 },
    ]);
  });
});

it("spaces a time chart by date", () => {
  const points = [
    { date: "2026-12-01", weight: 80 },
    { date: "2026-12-02", weight: 81 },
    { date: "2026-12-11", weight: 82 },
  ];
  const [a, b, c] = chartGeometry(points, 320, 168, "time")!.coords;
  expect((b.x - a.x) / (c.x - a.x)).toBeCloseTo(0.1);
  const even = chartGeometry(points, 320, 168)!.coords;
  expect((even[1].x - even[0].x) / (even[2].x - even[0].x)).toBeCloseTo(0.5);
});
