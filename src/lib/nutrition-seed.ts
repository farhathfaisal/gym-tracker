import { addDays } from "@/lib/domain";
import { sortFoods, type FoodEntry, type FoodSource, type NutritionSnapshot } from "@/lib/nutrition";

type Row = [name: string, portion: string | null, calories: number, source: FoodSource];

const MEALS: Row[][] = [
  [
    ["Porridge with banana", "1 bowl, ~300 g, made with milk", 390, "text"],
    ["Flat white", "Regular, full cream milk", 130, "text"],
  ],
  [
    ["Eggs on toast", "2 eggs, 2 slices, 1 tsp butter", 410, "photo"],
    ["Chicken burrito bowl", "~450 g with rice and beans", 720, "photo"],
    ["Protein bar", "60 g bar", 210, "manual"],
    ["Pasta bolognese", "~400 g cooked", 640, "text"],
  ],
  [
    ["Greek yoghurt and berries", "200 g yoghurt, 80 g berries", 260, "text"],
    ["Chicken wrap", "1 large wrap with mayo", 560, "photo"],
    ["Salmon, rice and greens", "150 g salmon, 1 cup rice", 690, "photo"],
  ],
];

export function buildNutritionSeed(today: string, now = Date.now()): NutritionSnapshot {
  const foods: FoodEntry[] = [];
  for (let daysAgo = 0; daysAgo < 12; daysAgo += 1) {
    if (daysAgo === 4) continue;
    const rows = daysAgo === 0 ? MEALS[0] : MEALS[1 + (daysAgo % 2)];
    rows.forEach(([name, portion, calories, source], index) => {
      foods.push({
        id: `00000000-0000-4000-9000-${String(daysAgo * 10 + index).padStart(12, "0")}`,
        date: addDays(today, -daysAgo),
        name,
        portion,
        calories,
        source,
        createdAt: new Date(now - daysAgo * 86_400_000 - (rows.length - index) * 60_000).toISOString(),
      });
    });
  }
  const weights = [82.6, 82.1, 82.3, 81.7, 81.4, 81.5, 80.9].map((weight, index) => ({
    date: addDays(today, (index - 7) * 4),
    weight,
  }));
  return { foods: sortFoods(foods), weights, target: null };
}
