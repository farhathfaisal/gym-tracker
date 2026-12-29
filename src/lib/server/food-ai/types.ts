import type { FoodEstimate } from "@/lib/nutrition";

export type FoodPhoto = { mediaType: string; base64: string };

export type FoodInput = { text: string; photo: FoodPhoto | null };

/** Turns a description or photo into itemised estimates. An empty list means no food was found. */
export interface FoodAnalyzer {
  analyze(input: FoodInput, signal: AbortSignal): Promise<FoodEstimate[]>;
}

export type FoodAiFailure = "credentials" | "quota" | "busy" | "refused" | "timeout" | "failed";

export class FoodAiError extends Error {
  constructor(
    readonly reason: FoodAiFailure,
    /** For the server log only. Never shown to the browser. */
    readonly detail: string,
  ) {
    super(`${reason}: ${detail}`);
  }
}
