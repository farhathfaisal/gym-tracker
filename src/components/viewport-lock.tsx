"use client";

import { useEffect } from "react";

function isStandalone() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    window.matchMedia("(display-mode: fullscreen)").matches ||
    ("standalone" in navigator &&
      Boolean((navigator as Navigator & { standalone?: boolean }).standalone))
  );
}

/**
 * iOS Home Screen PWAs report short dvh/svh/innerHeight (minus the top inset),
 * which leaves a dead white band at the bottom. Mark standalone for CSS (lvh/vh)
 * and publish a pixel --app-height as a WebKit fallback.
 */
export function ViewportLock() {
  useEffect(() => {
    const root = document.documentElement;

    function sync() {
      const standalone = isStandalone();
      root.classList.toggle("standalone", standalone);

      const inner = window.visualViewport?.height ?? window.innerHeight;
      // screen.height is the full physical CSS height in portrait on iOS.
      const screenH = window.screen?.height ?? 0;
      const height = standalone ? Math.max(inner, screenH || inner) : inner;
      root.style.setProperty("--app-height", `${Math.round(height)}px`);
    }

    sync();
    window.addEventListener("resize", sync);
    window.visualViewport?.addEventListener("resize", sync);
    window.visualViewport?.addEventListener("scroll", sync);
    const media = window.matchMedia("(display-mode: standalone)");
    media.addEventListener?.("change", sync);

    return () => {
      window.removeEventListener("resize", sync);
      window.visualViewport?.removeEventListener("resize", sync);
      window.visualViewport?.removeEventListener("scroll", sync);
      media.removeEventListener?.("change", sync);
    };
  }, []);

  return null;
}
