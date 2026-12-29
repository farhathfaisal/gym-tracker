import { melbourneToday } from "@/lib/domain";
import { historyStart } from "@/lib/nutrition";
import {
  createMockNutritionRepository,
  type NutritionRepository,
} from "@/lib/nutrition-repository";
import { buildNutritionSeed } from "@/lib/nutrition-seed";
import { createAdminClient } from "@/lib/supabase/admin";
import { createSupabaseNutritionRepository } from "@/lib/supabase/nutrition";

let mock: NutritionRepository | null = null;

export function nutritionRepository(): NutritionRepository {
  const today = melbourneToday();
  if (process.env.GYM_DATA === "mock") {
    mock ??= createMockNutritionRepository(buildNutritionSeed(today));
    return mock;
  }
  return createSupabaseNutritionRepository(createAdminClient(), historyStart(today));
}
