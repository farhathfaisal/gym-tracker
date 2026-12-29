import type { Snapshot } from "@/lib/domain";
import type { NutritionOp, NutritionSnapshot } from "@/lib/nutrition";
import { NutritionSetupError, type NutritionRepository } from "@/lib/nutrition-repository";
import type { Op } from "@/lib/ops";
import type { GymRepository } from "@/lib/repository";
import { UNLOCK_COOKIE, UNLOCK_STORAGE_KEY } from "@/lib/cookies";

function clearUnlockCookie() {
  if (typeof document === "undefined") return;
  document.cookie = `${UNLOCK_COOKIE}=; Max-Age=0; Path=/`;
  try {
    localStorage.removeItem(UNLOCK_STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

/** Fetches with the session cookie. Throws "locked" when the passcode is needed again. */
export async function sessionFetch(path: string, init?: RequestInit): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(path, { ...init, credentials: "same-origin" });
  } catch {
    throw new Error("network");
  }
  if (response.status === 401) {
    clearUnlockCookie();
    throw new Error("locked");
  }
  return response;
}

async function request(path: string, init?: RequestInit): Promise<Response> {
  const response = await sessionFetch(path, init);
  if (!response.ok) throw new Error("network");
  return response;
}

export function createHttpRepository(): GymRepository {
  return {
    async load(): Promise<Snapshot> {
      const response = await request("/api/data");
      return (await response.json()) as Snapshot;
    },
    async apply(op: Op): Promise<void> {
      await request("/api/sync", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(op),
      });
    },
  };
}

async function nutritionRequest(init?: RequestInit): Promise<Response> {
  const response = await sessionFetch("/api/nutrition", init);
  if (response.ok) return response;
  if (response.status === 503) throw new NutritionSetupError();
  if (response.status === 400) throw new Error("rejected");
  throw new Error("network");
}

export function createHttpNutritionRepository(): NutritionRepository {
  return {
    async load() {
      return (await (await nutritionRequest()).json()) as NutritionSnapshot;
    },
    async apply(op: NutritionOp) {
      await nutritionRequest({
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(op),
      });
    },
  };
}
