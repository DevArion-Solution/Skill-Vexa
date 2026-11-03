"use client";

import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import { apiRequest, ApiError, reportApiError } from "@/lib/api";

// Keep a local cache for fast/offline rendering while synchronizing signed-in users to PostgreSQL.
const listeners = new Set();
const pendingWrites = new Map();

export function clearStoredUserState() {
  pendingWrites.forEach((timer) => clearTimeout(timer));
  pendingWrites.clear();
  try {
    for (let index = window.localStorage.length - 1; index >= 0; index -= 1) {
      const key = window.localStorage.key(index);
      if (key?.startsWith("skillvexa-admin-") || key === "skillvexa-flashcards-progress") {
        window.localStorage.removeItem(key);
      }
    }
  } catch {
    console.warn("Could not clear locally cached learner data during logout.");
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function readRaw(key) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function useStoredValue(key, fallback = null) {
  const raw = useSyncExternalStore(subscribe, () => readRaw(key), () => null);
  const localChanges = useRef(0);
  let value = fallback;
  if (raw) {
    try {
      value = JSON.parse(raw);
    } catch {
      value = fallback;
    }
  }

  useEffect(() => {
    let active = true;
    const versionAtLoad = localChanges.current;
    apiRequest(`/api/me/state/${encodeURIComponent(key)}`)
      .then(({ value: savedValue }) => {
        if (!active || localChanges.current !== versionAtLoad) return;
        try {
          window.localStorage.setItem(key, JSON.stringify(savedValue));
        } catch {
          reportApiError(new Error("Local storage is unavailable."));
        }
        listeners.forEach((listener) => listener());
      })
      .catch((error) => {
        if (error instanceof ApiError && [401, 404].includes(error.status)) return;
        if (active) reportApiError(error);
      });
    return () => {
      active = false;
    };
  }, [key]);

  const setValue = useCallback(
    (next) => {
      localChanges.current += 1;
      try {
        if (next === null || next === undefined) window.localStorage.removeItem(key);
        else window.localStorage.setItem(key, JSON.stringify(next));
      } catch {
        reportApiError(new Error("Local storage is unavailable."));
      }
      listeners.forEach((listener) => listener());
      const previous = pendingWrites.get(key);
      if (previous) clearTimeout(previous);
      const timer = setTimeout(async () => {
        pendingWrites.delete(key);
        try {
          if (next === null || next === undefined) {
            await apiRequest(`/api/me/state/${encodeURIComponent(key)}`, { method: "DELETE" });
          } else {
            await apiRequest(`/api/me/state/${encodeURIComponent(key)}`, {
              method: "PUT",
              body: JSON.stringify({ value: next }),
            });
          }
        } catch (error) {
          if (error instanceof ApiError && error.status === 401) return;
          reportApiError(error);
        }
      }, 350);
      pendingWrites.set(key, timer);
    },
    [key]
  );

  return [value, setValue];
}
