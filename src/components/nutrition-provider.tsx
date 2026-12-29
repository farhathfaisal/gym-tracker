"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { melbourneToday } from "@/lib/domain";
import { createHttpNutritionRepository } from "@/lib/http-repository";
import {
  createNutritionController,
  initialNutritionState,
  type NutritionController,
} from "@/lib/nutrition-controller";
import { createMockNutritionRepository } from "@/lib/nutrition-repository";
import { buildNutritionSeed } from "@/lib/nutrition-seed";
import { browserKv } from "@/lib/storage";

const NutritionContext = createContext<NutritionController | null>(null);

export function useNutrition() {
  const controller = useContext(NutritionContext);
  if (!controller) throw new Error("The food log is still loading");
  const state = useSyncExternalStore(
    controller.subscribe,
    controller.getState,
    () => initialNutritionState,
  );
  return { ...state, api: controller };
}

export function NutritionProvider({
  children,
  onLocked,
}: {
  children: ReactNode;
  onLocked: () => void;
}) {
  const [controller] = useState(() => {
    const mock = process.env.NEXT_PUBLIC_USE_MOCK === "true";
    return createNutritionController({
      repo: mock
        ? createMockNutritionRepository(buildNutritionSeed(melbourneToday()))
        : createHttpNutritionRepository(),
      storage: browserKv(),
      storageKey: mock ? "gym.nutrition.mock.v1" : "gym.nutrition.v1",
      online: () => navigator.onLine,
    });
  });

  useEffect(() => {
    void controller.sync();
    const sync = () => {
      if (document.visibilityState === "visible") void controller.sync();
    };
    const unsubscribe = controller.subscribe(() => {
      if (controller.getState().problem === "locked") onLocked();
    });
    window.addEventListener("online", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      unsubscribe();
      window.removeEventListener("online", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [controller, onLocked]);

  return <NutritionContext.Provider value={controller}>{children}</NutritionContext.Provider>;
}
