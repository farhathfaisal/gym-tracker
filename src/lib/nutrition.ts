import { addDays, melbourneToday, roundWeight } from "@/lib/domain";

export const FOOD_SOURCES = ["manual", "text", "photo"] as const;
export type FoodSource = (typeof FOOD_SOURCES)[number];

export type FoodEntry = {
  id: string;
  date: string;
  name: string;
  portion: string | null;
  calories: number;
  source: FoodSource;
  createdAt: string;
};

export type BodyWeight = { date: string; weight: number };

export type NutritionSnapshot = {
  foods: FoodEntry[];
  weights: BodyWeight[];
  target: number | null;
};

export type NutritionOp =
  | { kind: "save-foods"; foods: FoodEntry[] }
  | { kind: "delete-food"; id: string }
  | { kind: "save-weight"; date: string; weight: number }
  | { kind: "delete-weight"; date: string }
  | { kind: "set-target"; target: number | null };

export const EMPTY_NUTRITION: NutritionSnapshot = { foods: [], weights: [], target: null };

export const MAX_NAME = 120;
export const MAX_PORTION = 200;
export const MAX_CALORIES = 10_000;
export const MAX_TARGET = 20_000;
export const MAX_FOODS_PER_SAVE = 20;
export const MIN_BODY_WEIGHT = 20;
export const MAX_BODY_WEIGHT = 400;

/** Food older than this isn't sent to the phone, so the screen doesn't browse past it. */
export const HISTORY_DAYS = 400;

export function historyStart(today: string): string {
  return weekDays(addDays(today, -HISTORY_DAYS))[0];
}

export function isDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function wholeNumber(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;
}

export function parseWholeNumber(raw: string, min: number, max: number): number | null {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const value = Number(trimmed);
  return wholeNumber(value, min, max) ? value : null;
}

export function parseCalories(raw: string): number | null {
  return parseWholeNumber(raw, 0, MAX_CALORIES);
}

export function parseBodyWeight(raw: string): number | null {
  const trimmed = raw.trim().replace(",", ".");
  if (!/^\d+(\.\d*)?$/.test(trimmed)) return null;
  const value = roundWeight(Number(trimmed));
  return value >= MIN_BODY_WEIGHT && value <= MAX_BODY_WEIGHT ? value : null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function parseFood(value: unknown): FoodEntry | null {
  if (!value || typeof value !== "object") return null;
  const food = value as Record<string, unknown>;
  const name = typeof food.name === "string" ? food.name.trim() : "";
  const portion = typeof food.portion === "string" ? food.portion.trim() || null : null;
  if (typeof food.id !== "string" || !UUID.test(food.id)) return null;
  if (!isDate(food.date)) return null;
  if (!name || name.length > MAX_NAME) return null;
  if (portion && portion.length > MAX_PORTION) return null;
  if (!wholeNumber(food.calories, 0, MAX_CALORIES)) return null;
  if (!FOOD_SOURCES.includes(food.source as FoodSource)) return null;
  if (typeof food.createdAt !== "string" || Number.isNaN(Date.parse(food.createdAt))) return null;
  return {
    id: food.id,
    date: food.date,
    name,
    portion,
    calories: food.calories,
    source: food.source as FoodSource,
    createdAt: new Date(food.createdAt).toISOString(),
  };
}

/** Checks an edit sent by the browser. Null means it must not be stored. */
export function parseNutritionOp(value: unknown): NutritionOp | null {
  if (!value || typeof value !== "object") return null;
  const op = value as Record<string, unknown>;
  switch (op.kind) {
    case "save-foods": {
      if (!Array.isArray(op.foods)) return null;
      if (op.foods.length === 0 || op.foods.length > MAX_FOODS_PER_SAVE) return null;
      const foods = op.foods.map(parseFood);
      if (foods.some((food) => food === null)) return null;
      return { kind: "save-foods", foods: foods as FoodEntry[] };
    }
    case "delete-food":
      if (typeof op.id !== "string" || !UUID.test(op.id)) return null;
      return { kind: "delete-food", id: op.id };
    case "save-weight":
      if (!isDate(op.date) || typeof op.weight !== "number") return null;
      if (!(op.weight >= MIN_BODY_WEIGHT && op.weight <= MAX_BODY_WEIGHT)) return null;
      return { kind: "save-weight", date: op.date, weight: roundWeight(op.weight) };
    case "delete-weight":
      return isDate(op.date) ? { kind: "delete-weight", date: op.date } : null;
    case "set-target":
      if (op.target !== null && !wholeNumber(op.target, 1, MAX_TARGET)) return null;
      return { kind: "set-target", target: op.target };
    default:
      return null;
  }
}

export function sortFoods(foods: FoodEntry[]): FoodEntry[] {
  return [...foods].sort(
    (a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id),
  );
}

export function applyNutritionOp(snapshot: NutritionSnapshot, op: NutritionOp): NutritionSnapshot {
  switch (op.kind) {
    case "save-foods": {
      const ids = new Set(op.foods.map((food) => food.id));
      return {
        ...snapshot,
        foods: sortFoods([...snapshot.foods.filter((food) => !ids.has(food.id)), ...op.foods]),
      };
    }
    case "delete-food":
      return { ...snapshot, foods: snapshot.foods.filter((food) => food.id !== op.id) };
    case "save-weight":
      return {
        ...snapshot,
        weights: [
          ...snapshot.weights.filter((item) => item.date !== op.date),
          { date: op.date, weight: op.weight },
        ].sort((a, b) => a.date.localeCompare(b.date)),
      };
    case "delete-weight":
      return { ...snapshot, weights: snapshot.weights.filter((item) => item.date !== op.date) };
    case "set-target":
      return { ...snapshot, target: op.target };
  }
}

export function foodsOn(foods: FoodEntry[], date: string): FoodEntry[] {
  return foods.filter((food) => food.date === date);
}

export function totalCalories(foods: { calories: number }[]): number {
  return foods.reduce((sum, food) => sum + food.calories, 0);
}

/** Monday to Sunday of the week that holds this date. */
export function weekDays(date: string): string[] {
  const weekday = new Date(`${date}T00:00:00.000Z`).getUTCDay();
  const monday = addDays(date, -((weekday + 6) % 7));
  return Array.from({ length: 7 }, (_, index) => addDays(monday, index));
}

export type WeekSummary = {
  days: { date: string; calories: number; logged: boolean }[];
  total: number;
  loggedDays: number;
  average: number | null;
};

/** The average covers only days with something logged, so a gap doesn't read as fasting. */
export function summarizeWeek(foods: FoodEntry[], date: string): WeekSummary {
  const days = weekDays(date).map((day) => {
    const entries = foodsOn(foods, day);
    return { date: day, calories: totalCalories(entries), logged: entries.length > 0 };
  });
  const total = totalCalories(days);
  const loggedDays = days.filter((day) => day.logged).length;
  return {
    days,
    total,
    loggedDays,
    average: loggedDays === 0 ? null : Math.round(total / loggedDays),
  };
}

export function formatCalories(value: number): string {
  return new Intl.NumberFormat("en-AU").format(value);
}

/** Time of day, or null when the food was added on a different day from the one it's logged to. */
export function loggedTime(food: FoodEntry): string | null {
  const created = new Date(food.createdAt);
  if (melbourneToday(created) !== food.date) return null;
  return new Intl.DateTimeFormat("en-AU", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Australia/Melbourne",
  }).format(created);
}

/** One line of an AI estimate. The portion says what the calorie figure assumes. */
export type FoodEstimate = { name: string; portion: string; calories: number };

export const MAX_FOOD_TEXT = 1000;
/** Vercel refuses request bodies over 4.5 MB, so the photo limit sits below that. */
export const MAX_PHOTO_BYTES = 4 * 1024 * 1024;

export type FoodDraft = { key: string; name: string; portion: string; calories: string };

export function blankDraft(): FoodDraft {
  return { key: crypto.randomUUID(), name: "", portion: "", calories: "" };
}

export function draftValid(draft: FoodDraft): boolean {
  return (
    draft.name.trim().length > 0 &&
    draft.name.trim().length <= MAX_NAME &&
    draft.portion.trim().length <= MAX_PORTION &&
    parseCalories(draft.calories) !== null
  );
}

export function draftTotal(drafts: FoodDraft[]): number {
  return drafts.reduce((sum, draft) => sum + (parseCalories(draft.calories) ?? 0), 0);
}
