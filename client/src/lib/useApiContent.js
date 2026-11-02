"use client";

import { useEffect, useState } from "react";
import { apiRequest, reportApiError } from "@/lib/api";

const cache = new Map();
const CACHE_TTL_MS = 30_000;

function loadContent(type) {
  const cached = cache.get(type);
  if (cached?.promise) return cached.promise;
  if (cached?.items && Date.now() - cached.updatedAt < CACHE_TTL_MS) {
    return Promise.resolve(cached.items);
  }
  const entry = cached || { items: null, updatedAt: 0, promise: null, error: "" };
  const promise = apiRequest(`/api/content/${encodeURIComponent(type)}`)
    .then(({ items }) => {
      entry.items = items;
      entry.updatedAt = Date.now();
      entry.error = "";
      return items;
    })
    .catch((error) => {
      entry.error = error.message;
      reportApiError(error);
      throw error;
    })
    .finally(() => {
      entry.promise = null;
    });
  entry.promise = promise;
  cache.set(type, entry);
  return promise;
}

export function useApiContent(type) {
  const [content, setContent] = useState(() => {
    const cached = cache.get(type);
    return { items: cached?.items || [], loading: !cached?.items, error: cached?.error || "" };
  });

  useEffect(() => {
    let active = true;
    const reload = (event) => {
      if (event.detail?.type && event.detail.type !== type) return;
      cache.delete(type);
      setContent({ items: [], loading: true, error: "" });
      loadContent(type)
        .then((items) => { if (active) setContent({ items, loading: false, error: "" }); })
        .catch((error) => { if (active) setContent((value) => ({ ...value, loading: false, error: error.message })); });
    };
    loadContent(type)
      .then((items) => { if (active) setContent({ items, loading: false, error: "" }); })
      .catch((error) => { if (active) setContent((value) => ({ ...value, loading: false, error: error.message })); });
    window.addEventListener("skillvexa:content-updated", reload);
    return () => {
      active = false;
      window.removeEventListener("skillvexa:content-updated", reload);
    };
  }, [type]);

  return content;
}

export function useApiConfig(key, fallback) {
  const result = useApiContent("config");
  const record = result.items.find((item) => item.id === key);
  return {
    ...result,
    value: record?.items ?? record?.value ?? fallback,
  };
}

export function notifyApiContentChanged(type) {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("skillvexa:content-updated", { detail: { type } }));
  }
}

export function clearApiContentCache() {
  cache.clear();
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("skillvexa:content-updated"));
  }
}
