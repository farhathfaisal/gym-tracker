"use client";

import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { createController, initialGymState, type GymController } from "@/lib/controller";
import { melbourneToday } from "@/lib/domain";
import { createHttpRepository } from "@/lib/http-repository";
import { createMockRepository } from "@/lib/mock-repository";
import { buildSeed } from "@/lib/mock-seed";
import { NutritionProvider } from "@/components/nutrition-provider";
import { PinScreen } from "@/components/pin-screen";
import { Toaster } from "@/components/ui/toast";
import { ViewportLock } from "@/components/viewport-lock";
import type { GymRepository } from "@/lib/repository";
import { browserKv } from "@/lib/storage";
import { UNLOCK_COOKIE, UNLOCK_STORAGE_KEY } from "@/lib/cookies";

const GymContext = createContext<GymController | null>(null);

let mockRepo: GymRepository | null = null;

function repository(): GymRepository {
  if (process.env.NEXT_PUBLIC_USE_MOCK === "true") {
    mockRepo ??= createMockRepository(buildSeed(melbourneToday()));
    return mockRepo;
  }
  return createHttpRepository();
}

function readUnlocked(): boolean {
  const cookie = document.cookie.split(";").some((part) => part.trim() === `${UNLOCK_COOKIE}=1`);
  let stored = false;
  try {
    stored = localStorage.getItem(UNLOCK_STORAGE_KEY) === "1";
  } catch {
    stored = false;
  }
  return cookie || stored;
}

function subscribeToNothing(): () => void {
  return () => undefined;
}

export function useGym() {
  const controller = useContext(GymContext);
  if (!controller) throw new Error("Workouts are still loading");
  const state = useSyncExternalStore(
    controller.subscribe,
    controller.getState,
    () => initialGymState,
  );
  return { ...state, api: controller };
}

export function Providers({ children }: { children: ReactNode }) {
  const client = useSyncExternalStore(subscribeToNothing, () => true, () => false);
  /** Null until this visit unlocks or gets locked out. Until then the saved flag decides. */
  const [unlocked, setUnlocked] = useState<boolean | null>(null);
  const signedIn = client && (unlocked ?? readUnlocked());

  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }
  }, []);

  return (
    <Toaster>
      <ViewportLock />
      <div className="app">
        <div className="frame">
          <div className="shell">
            {!client ? <Splash /> : null}
            {client && signedIn ? (
              <GymShell onLocked={() => setUnlocked(false)}>{children}</GymShell>
            ) : null}
            {client && !signedIn ? <PinScreen onUnlocked={() => setUnlocked(true)} /> : null}
          </div>
        </div>
      </div>
    </Toaster>
  );
}

function GymShell({ children, onLocked }: { children: ReactNode; onLocked: () => void }) {
  const mock = process.env.NEXT_PUBLIC_USE_MOCK === "true";
  const [controller] = useState(() =>
    createController({
      repo: repository(),
      storage: browserKv(),
      storageKey: mock ? "gym.mock.v1" : "gym.v1",
      online: () => (typeof navigator === "undefined" ? true : navigator.onLine),
    }),
  );

  useEffect(() => {
    void controller.load();
    const sync = () => controller.refreshConnectivity();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [controller]);

  return (
    <GymContext.Provider value={controller}>
      <LockWatch onLocked={onLocked} />
      <NutritionProvider onLocked={onLocked}>
        <div className="shell">{children}</div>
      </NutritionProvider>
    </GymContext.Provider>
  );
}

function LockWatch({ onLocked }: { onLocked: () => void }) {
  const gym = useGym();
  useEffect(() => {
    if (gym.error === "locked") onLocked();
  }, [gym.error, onLocked]);
  return null;
}

function Splash() {
  return (
    <div className="boot" aria-label="Loading">
      <div className="spinner" />
    </div>
  );
}
