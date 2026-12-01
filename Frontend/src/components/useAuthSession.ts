"use client";

import { useEffect, useSyncExternalStore } from "react";
import { getMe } from "@/lib/app-api";
import { dashboardPathFor } from "@/lib/auth-validation";
import {
  SESSION_EVENT,
  SESSION_STORAGE_KEY,
  getCachedSessionSnapshot,
} from "@/lib/session-cache";

function subscribeSession(callback: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === SESSION_STORAGE_KEY) {
      callback();
    }
  };
  window.addEventListener(SESSION_EVENT, callback);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(SESSION_EVENT, callback);
    window.removeEventListener("storage", onStorage);
  };
}

export function useAuthSession() {
  const user = useSyncExternalStore(
    subscribeSession,
    getCachedSessionSnapshot,
    () => null,
  );

  useEffect(() => {
    void getMe();
  }, []);

  return {
    user,
    dashboardHref: user ? dashboardPathFor(user.roles) : null,
  };
}
