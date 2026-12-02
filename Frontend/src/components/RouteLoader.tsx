"use client";

import { useEffect, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Loader2 } from "lucide-react";
import styles from "./route-loader.module.css";

export function RouteLoader() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const routeKey = `${pathname}?${searchParams.toString()}`;
  const [loadingRouteKey, setLoadingRouteKey] = useState<string | null>(null);

  const navigating = loadingRouteKey !== null && loadingRouteKey === routeKey;

  useEffect(() => {
    if (!navigating) return;
    const timer = setTimeout(() => setLoadingRouteKey(null), 8000);
    return () => clearTimeout(timer);
  }, [navigating]);

  useEffect(() => {
    const onDocumentClick = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }

      const target = event.target as HTMLElement | null;
      const anchor = target?.closest("a");
      if (!anchor) return;

      const href = anchor.getAttribute("href");
      if (
        !href ||
        href.startsWith("#") ||
        anchor.target === "_blank" ||
        anchor.hasAttribute("download")
      ) {
        return;
      }

      try {
        const nextUrl = new URL(href, window.location.origin);
        if (nextUrl.origin !== window.location.origin) return;

        const sameLocation =
          nextUrl.pathname === window.location.pathname &&
          nextUrl.search === window.location.search;
        if (sameLocation) return;

        setLoadingRouteKey(
          `${window.location.pathname}?${new URLSearchParams(window.location.search).toString()}`,
        );
      } catch {
        // Ignore malformed URLs
      }
    };

    document.addEventListener("click", onDocumentClick);
    return () => document.removeEventListener("click", onDocumentClick);
  }, []);

  return (
    <AnimatePresence>
      {navigating ? (
        <>
          <motion.div
            key="route-bar"
            className={styles.barTrack}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <motion.div
              className={styles.barFill}
              initial={{ width: "8%" }}
              animate={{ width: "86%" }}
              transition={{ duration: 2.2, ease: [0.16, 1, 0.3, 1] }}
            />
          </motion.div>
          <motion.div
            key="route-pill"
            className={styles.pill}
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, y: -8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.96 }}
            transition={{ duration: 0.18 }}
          >
            <Loader2 size={14} className={styles.spinner} aria-hidden="true" />
            <span>Loading…</span>
          </motion.div>
        </>
      ) : null}
    </AnimatePresence>
  );
}
