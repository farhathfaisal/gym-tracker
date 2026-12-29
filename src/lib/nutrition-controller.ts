import {
  applyNutritionOp,
  EMPTY_NUTRITION,
  type BodyWeight,
  type FoodEntry,
  type NutritionOp,
  type NutritionSnapshot,
} from "@/lib/nutrition";
import type { NutritionRepository } from "@/lib/nutrition-repository";
import type { Kv } from "@/lib/storage";

export type NutritionState = NutritionSnapshot & {
  status: "loading" | "ready" | "error";
  pending: number;
  /** Last sync problem. "locked" means the passcode is needed again. */
  problem: "locked" | "setup" | "offline" | "rejected" | null;
};

export type NutritionController = {
  getState: () => NutritionState;
  subscribe: (listener: () => void) => () => void;
  sync: () => Promise<void>;
  saveFoods: (foods: FoodEntry[]) => void;
  deleteFood: (id: string) => void;
  saveWeight: (weight: BodyWeight) => void;
  deleteWeight: (date: string) => void;
  setTarget: (target: number | null) => void;
};

export const initialNutritionState: NutritionState = {
  ...EMPTY_NUTRITION,
  status: "loading",
  pending: 0,
  problem: null,
};

type Options = {
  repo: NutritionRepository;
  storage: Kv;
  storageKey: string;
  online?: () => boolean;
  schedule?: (ms: number, fn: () => void) => () => void;
};

function problemFrom(error: unknown): Exclude<NutritionState["problem"], null> {
  const message = error instanceof Error ? error.message : "";
  if (message === "locked" || message === "setup" || message === "rejected") return message;
  return "offline";
}

/**
 * Same contract as the workout controller: edits show at once, wait in a queue
 * on the phone, and are replayed over whatever the server last returned.
 * It is separate so a nutrition failure can never hold up a workout save.
 */
export function createNutritionController(options: Options): NutritionController {
  const online = options.online ?? (() => true);
  const schedule =
    options.schedule ??
    ((ms, fn) => {
      const id = setTimeout(fn, ms);
      return () => clearTimeout(id);
    });
  const cacheKey = `${options.storageKey}.cache`;
  const queueKey = `${options.storageKey}.queue`;
  const listeners = new Set<() => void>();
  let attempt = 0;
  let cancelRetry = () => {};
  let chain: Promise<void> = Promise.resolve();

  function read<T>(key: string, valid: (value: T) => boolean): T | null {
    try {
      const raw = options.storage.getItem(key);
      if (!raw) return null;
      const value = JSON.parse(raw) as T;
      return valid(value) ? value : null;
    } catch {
      return null;
    }
  }

  let queue = read<NutritionOp[]>(queueKey, Array.isArray) ?? [];
  const cached = read<NutritionSnapshot>(
    cacheKey,
    (value) => Array.isArray(value?.foods) && Array.isArray(value?.weights),
  );
  let state: NutritionState = {
    ...initialNutritionState,
    ...(cached ? { ...cached, status: "ready" as const } : {}),
    pending: queue.length,
  };

  function set(patch: Partial<NutritionState>) {
    state = { ...state, ...patch, pending: queue.length };
    for (const listener of listeners) listener();
  }

  function store(snapshot: NutritionSnapshot, patch: Partial<NutritionState>) {
    const { foods, weights, target } = snapshot;
    options.storage.setItem(cacheKey, JSON.stringify({ foods, weights, target }));
    set({ foods, weights, target, ...patch });
  }

  function writeQueue() {
    options.storage.setItem(queueKey, JSON.stringify(queue));
  }

  async function run() {
    cancelRetry();
    if (!online()) {
      set({ problem: "offline", status: state.status === "loading" ? "error" : state.status });
      return;
    }
    let rejected = false;
    try {
      do {
        while (queue.length > 0) {
          try {
            await options.repo.apply(queue[0]);
          } catch (error) {
            // Retrying an edit the server calls invalid would block every later one.
            if (problemFrom(error) !== "rejected") throw error;
            rejected = true;
          }
          queue = queue.slice(1);
          writeQueue();
        }
        const fresh = await options.repo.load();
        store(queue.reduce(applyNutritionOp, fresh), { status: "ready" });
      } while (queue.length > 0);
      attempt = 0;
      set({ problem: rejected ? "rejected" : null });
    } catch (error) {
      const problem = problemFrom(error);
      set({ problem, status: state.status === "loading" ? "error" : state.status });
      if (problem === "locked" || queue.length === 0) return;
      attempt += 1;
      cancelRetry = schedule(Math.min(30_000, 800 * 2 ** (attempt - 1)), () => void sync());
    }
  }

  function sync(): Promise<void> {
    chain = chain.then(run);
    return chain;
  }

  function commit(op: NutritionOp) {
    queue = [...queue, op];
    writeQueue();
    store(applyNutritionOp(state, op), {});
    void sync();
  }

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    sync,
    saveFoods: (foods) => commit({ kind: "save-foods", foods }),
    deleteFood: (id) => commit({ kind: "delete-food", id }),
    saveWeight: ({ date, weight }) => commit({ kind: "save-weight", date, weight }),
    deleteWeight: (date) => commit({ kind: "delete-weight", date }),
    setTarget: (target) => commit({ kind: "set-target", target }),
  };
}
