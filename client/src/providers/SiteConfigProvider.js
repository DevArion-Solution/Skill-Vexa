"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { siteConfig as fallbackConfig } from "@/config/SiteConfig";
import { apiRequest, reportApiError } from "@/lib/api";

const SiteConfigContext = createContext(fallbackConfig);

export function SiteConfigProvider({ children }) {
  const [siteConfig, setSiteConfig] = useState(fallbackConfig);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const { item } = await apiRequest("/api/content/config/siteConfig");
        if (active && item.value && typeof item.value === "object") setSiteConfig(item.value);
      } catch (error) {
        if (active) reportApiError(error);
      }
    }
    load();
    window.addEventListener("skillvexa:site-config-updated", load);
    return () => {
      active = false;
      window.removeEventListener("skillvexa:site-config-updated", load);
    };
  }, []);

  return <SiteConfigContext.Provider value={siteConfig}>{children}</SiteConfigContext.Provider>;
}

export function useSiteConfig() {
  return useContext(SiteConfigContext);
}
