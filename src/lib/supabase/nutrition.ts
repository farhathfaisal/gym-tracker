import type { SupabaseClient } from "@supabase/supabase-js";
import { sortFoods, type FoodEntry, type FoodSource } from "@/lib/nutrition";
import { NutritionSetupError, type NutritionRepository } from "@/lib/nutrition-repository";

const PAGE_SIZE = 1000;

type FoodRow = {
  id: string;
  date: string;
  name: string;
  portion: string | null;
  calories: number;
  source: FoodSource;
  created_at: string;
};

type WeightRow = { date: string; weight_kg: number | string };

type DbError = { code?: string; message: string } | null;

function assertOk(error: DbError) {
  if (!error) return;
  // PostgREST and Postgres codes for a table that doesn't exist.
  if (error.code === "PGRST205" || error.code === "42P01") throw new NutritionSetupError();
  throw new Error(error.message);
}

async function allRows<T>(
  page: (from: number, to: number) => PromiseLike<{ data: unknown; error: DbError }>,
): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const { data, error } = await page(rows.length, rows.length + PAGE_SIZE - 1);
    assertOk(error);
    const batch = (data ?? []) as T[];
    rows.push(...batch);
    // A project can cap pages below PAGE_SIZE, so only an empty page is the end.
    if (batch.length === 0) return rows;
  }
}

function mapFood(row: FoodRow): FoodEntry {
  return {
    id: row.id,
    date: row.date,
    name: row.name,
    portion: row.portion,
    calories: row.calories,
    source: row.source,
    createdAt: new Date(row.created_at).toISOString(),
  };
}

export function createSupabaseNutritionRepository(
  client: SupabaseClient,
  since: string,
): NutritionRepository {
  return {
    async load() {
      const [foods, weights, settings] = await Promise.all([
        allRows<FoodRow>((from, to) =>
          client
            .from("gym_food_entries")
            .select("id, date, name, portion, calories, source, created_at")
            .gte("date", since)
            .order("date")
            .order("id")
            .range(from, to),
        ),
        allRows<WeightRow>((from, to) =>
          client.from("gym_body_weights").select("date, weight_kg").order("date").range(from, to),
        ),
        client.from("gym_nutrition_settings").select("calorie_target").eq("id", 1).maybeSingle(),
      ]);
      assertOk(settings.error);
      return {
        foods: sortFoods(foods.map(mapFood)),
        weights: weights.map((row) => ({ date: row.date, weight: Number(row.weight_kg) })),
        target: (settings.data?.calorie_target as number | null | undefined) ?? null,
      };
    },
    async apply(op) {
      const updated_at = new Date().toISOString();
      switch (op.kind) {
        case "save-foods": {
          const { error } = await client.from("gym_food_entries").upsert(
            op.foods.map((food) => ({
              id: food.id,
              date: food.date,
              name: food.name,
              portion: food.portion,
              calories: food.calories,
              source: food.source,
              created_at: food.createdAt,
              updated_at,
            })),
          );
          return assertOk(error);
        }
        case "delete-food": {
          const { error } = await client.from("gym_food_entries").delete().eq("id", op.id);
          return assertOk(error);
        }
        case "save-weight": {
          const { error } = await client
            .from("gym_body_weights")
            .upsert({ date: op.date, weight_kg: op.weight, updated_at });
          return assertOk(error);
        }
        case "delete-weight": {
          const { error } = await client.from("gym_body_weights").delete().eq("date", op.date);
          return assertOk(error);
        }
        case "set-target": {
          const { error } = await client
            .from("gym_nutrition_settings")
            .upsert({ id: 1, calorie_target: op.target, updated_at });
          return assertOk(error);
        }
      }
    },
  };
}
