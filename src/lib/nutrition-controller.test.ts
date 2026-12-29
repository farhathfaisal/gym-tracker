import { describe, expect, it } from "vitest";
import { EMPTY_NUTRITION, type FoodEntry } from "@/lib/nutrition";
import { createNutritionController } from "@/lib/nutrition-controller";
import { createMockNutritionRepository } from "@/lib/nutrition-repository";
import { memoryKv } from "@/lib/storage";

const lunch: FoodEntry = {
  id: "00000000-0000-4000-8000-000000000001",
  date: "2026-12-29",
  name: "Wrap",
  portion: null,
  calories: 560,
  source: "manual",
  createdAt: "2026-12-29T02:00:00.000Z",
};

function harness(storage = memoryKv(), repo = createMockNutritionRepository(EMPTY_NUTRITION)) {
  let online = true;
  let retry: (() => void) | null = null;
  const controller = createNutritionController({
    repo,
    storage,
    storageKey: "test",
    online: () => online,
    schedule: (_ms, fn) => {
      retry = fn;
      return () => {
        retry = null;
      };
    },
  });
  return {
    controller,
    repo,
    storage,
    setOnline: (value: boolean) => {
      online = value;
    },
    async retry() {
      retry?.();
      await controller.sync();
    },
  };
}

describe("nutrition controller", () => {
  it("shows an edit at once and saves it", async () => {
    const { controller, repo } = harness();
    await controller.sync();
    controller.saveFoods([lunch]);
    expect(controller.getState().foods).toEqual([lunch]);
    await controller.sync();
    expect(repo.peek().foods).toEqual([lunch]);
    expect(controller.getState()).toMatchObject({ pending: 0, problem: null, status: "ready" });
  });

  it("keeps an edit through a failed save, then retries it", async () => {
    const h = harness();
    await h.controller.sync();
    h.repo.failNext(1);
    h.controller.saveWeight({ date: "2026-12-29", weight: 80 });
    await Promise.resolve();
    await h.controller.sync();
    await h.retry();
    expect(h.repo.peek().weights).toEqual([{ date: "2026-12-29", weight: 80 }]);
    expect(h.controller.getState().pending).toBe(0);
  });

  it("carries offline edits over a restart", async () => {
    const first = harness();
    await first.controller.sync();
    first.setOnline(false);
    first.controller.saveFoods([lunch]);
    first.controller.setTarget(2000);
    await first.controller.sync();
    expect(first.controller.getState()).toMatchObject({ pending: 2, problem: "offline" });
    expect(first.repo.peek().foods).toEqual([]);

    const second = harness(first.storage, first.repo);
    expect(second.controller.getState()).toMatchObject({ status: "ready", foods: [lunch], pending: 2 });
    await second.controller.sync();
    expect(first.repo.peek()).toMatchObject({ foods: [lunch], target: 2000 });
  });

  it("drops an edit the server calls invalid instead of blocking later ones", async () => {
    const { controller, repo } = harness();
    await controller.sync();
    repo.failNext(1, "rejected");
    controller.saveFoods([lunch]);
    controller.setTarget(1800);
    await controller.sync();
    expect(controller.getState()).toMatchObject({ foods: [], target: 1800, pending: 0 });
    expect(repo.peek().foods).toEqual([]);
  });

  it.each(["locked", "setup"] as const)("reports %s and keeps the edit", async (problem) => {
    const { controller, repo } = harness();
    await controller.sync();
    repo.failNext(5, problem);
    controller.saveFoods([lunch]);
    await controller.sync();
    expect(controller.getState()).toMatchObject({ problem, pending: 1, foods: [lunch] });
  });

  it("is an error, not an empty log, when the first load fails", async () => {
    const { controller, repo } = harness();
    repo.failNext(1);
    await controller.sync();
    expect(controller.getState().status).toBe("error");
  });
});
