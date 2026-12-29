import { applyNutritionOp, type NutritionOp, type NutritionSnapshot } from "@/lib/nutrition";

export interface NutritionRepository {
  load(): Promise<NutritionSnapshot>;
  apply(op: NutritionOp): Promise<void>;
}

/** The nutrition tables don't exist yet, so the migration still has to be applied. */
export class NutritionSetupError extends Error {
  constructor() {
    super("setup");
  }
}

export type MockNutritionRepository = NutritionRepository & {
  failNext(times: number, message?: string): void;
  peek(): NutritionSnapshot;
};

export function createMockNutritionRepository(initial: NutritionSnapshot): MockNutritionRepository {
  let snapshot = structuredClone(initial);
  let failuresLeft = 0;
  let failure = "network";

  function gate() {
    if (failuresLeft === 0) return;
    failuresLeft -= 1;
    throw new Error(failure);
  }

  return {
    failNext(times, message = "network") {
      failuresLeft = times;
      failure = message;
    },
    peek: () => structuredClone(snapshot),
    async load() {
      gate();
      return structuredClone(snapshot);
    },
    async apply(op) {
      gate();
      snapshot = applyNutritionOp(snapshot, op);
    },
  };
}
