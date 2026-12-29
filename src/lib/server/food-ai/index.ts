import { createOpenAiFoodAnalyzer } from "@/lib/server/food-ai/openai";
import type { FoodAnalyzer } from "@/lib/server/food-ai/types";

const sampleAnalyzer: FoodAnalyzer = {
  async analyze({ text, photo }) {
    await new Promise((resolve) => setTimeout(resolve, 600));
    if (/nothing/i.test(text)) return [];
    return [
      { name: "Sample: grilled chicken", portion: "~150 g, 1 tsp oil", calories: 290 },
      { name: "Sample: white rice", portion: "1 cup cooked, ~160 g", calories: 205 },
      ...(photo ? [{ name: "Sample: side salad", portion: "~80 g, light dressing", calories: 60 }] : []),
    ];
  },
};

/** Null when no AI is configured. Manual entry doesn't depend on this. */
export function foodAnalyzer(): FoodAnalyzer | null {
  if (process.env.GYM_DATA === "mock" && process.env.FOOD_AI === "mock") return sampleAnalyzer;
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) return null;
  return createOpenAiFoodAnalyzer({ apiKey, model: process.env.OPENAI_FOOD_MODEL?.trim() });
}
