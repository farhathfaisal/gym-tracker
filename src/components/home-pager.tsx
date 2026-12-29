"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CaloriesScreen } from "@/components/calories-screen";
import { ExerciseLibraryScreen } from "@/components/exercise-library-screen";
import { HomeScreen } from "@/components/home-screen";
import { cn } from "@/lib/utils";

const PAGES = ["Workouts", "Exercises", "Calories"];

export function HomePager() {
  const pagerRef = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState(0);
  const dragging = useRef(false);

  const syncPage = useCallback(() => {
    const node = pagerRef.current;
    if (!node || node.clientWidth === 0) return;
    const next = Math.round(node.scrollLeft / node.clientWidth);
    setPage(Math.max(0, Math.min(PAGES.length - 1, next)));
  }, []);

  useEffect(() => {
    const node = pagerRef.current;
    if (!node) return;

    function onScroll() {
      if (!dragging.current) syncPage();
    }

    function onScrollEnd() {
      dragging.current = false;
      syncPage();
      const el = pagerRef.current;
      if (!el || el.clientWidth === 0) return;
      const target = Math.round(el.scrollLeft / el.clientWidth) * el.clientWidth;
      if (Math.abs(el.scrollLeft - target) > 1) {
        el.scrollTo({ left: target, behavior: "smooth" });
      }
    }

    node.addEventListener("scroll", onScroll, { passive: true });
    node.addEventListener("scrollend", onScrollEnd);
    return () => {
      node.removeEventListener("scroll", onScroll);
      node.removeEventListener("scrollend", onScrollEnd);
    };
  }, [syncPage]);

  function goTo(next: number) {
    const node = pagerRef.current;
    if (!node) return;
    node.scrollTo({ left: next * node.clientWidth, behavior: "smooth" });
    setPage(next);
  }

  return (
    <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
      <div
        className="pager"
        ref={pagerRef}
        aria-label="Workouts, exercises and calories"
        onPointerDown={() => {
          dragging.current = true;
        }}
        onPointerUp={() => {
          dragging.current = false;
          syncPage();
        }}
        onPointerCancel={() => {
          dragging.current = false;
          syncPage();
        }}
      >
        <div className="pager-page" aria-hidden={page !== 0}>
          <HomeScreen />
        </div>
        <div className="pager-page" aria-hidden={page !== 1}>
          <ExerciseLibraryScreen embedded />
        </div>
        <div className="pager-page" aria-hidden={page !== 2}>
          <CaloriesScreen embedded />
        </div>
      </div>
      <div
        className="pointer-events-none absolute inset-x-0 bottom-[calc(4.35rem+var(--safe-bottom))] z-40 flex justify-center gap-2"
        aria-hidden="true"
      >
        {PAGES.map((name, index) => (
          <span
            key={name}
            className={cn(
              "h-1.5 w-1.5 rounded-full transition-all",
              page === index ? "w-4 bg-foreground" : "bg-foreground/25",
            )}
          />
        ))}
      </div>
      <div className="sr-only">
        {PAGES.map((name, index) => (
          <button key={name} type="button" onClick={() => goTo(index)}>
            {name}
          </button>
        ))}
      </div>
    </div>
  );
}
