"use client";

import { TIMEZONE_COOKIE, isValidTimeZone } from "@/i18n/config";
import { refreshSessionWithMutex } from "@/lib/api-client";
import { useAuthStore } from "@/stores/auth.store";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { type ReactNode, createContext, useContext, useEffect, useState } from "react";
import { Toaster } from "sonner";

type Theme = "dark" | "light";

interface ThemeContextValue {
  theme: Theme;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: "dark",
  toggleTheme: () => {},
});

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}

export function AppProviders({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            retry: 1,
            refetchOnWindowFocus: false,
          },
        },
      }),
  );

  const [theme, setTheme] = useState<Theme>("dark");
  const isInitialized = useAuthStore((s) => s.isInitialized);

  useEffect(() => {
    const saved = window.localStorage.getItem("spectrace-theme");
    const initial: Theme = saved === "light" ? "light" : "dark";
    setTheme(initial);
    document.documentElement.setAttribute("data-theme", initial);
  }, []);

  useEffect(() => {
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (isValidTimeZone(tz) && !document.cookie.includes(`${TIMEZONE_COOKIE}=`)) {
        document.cookie = `${TIMEZONE_COOKIE}=${encodeURIComponent(tz)}; Path=/; Max-Age=31536000; SameSite=Lax`;
      }
    } catch {
      // Ignore if Intl is unavailable
    }
  }, []);

  useEffect(() => {
    if (!isInitialized) {
      void refreshSessionWithMutex();
    }
  }, [isInitialized]);

  const toggleTheme = () => {
    setTheme((prev) => {
      const next: Theme = prev === "dark" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", next);
      window.localStorage.setItem("spectrace-theme", next);
      return next;
    });
  };

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme }}>
      <QueryClientProvider client={queryClient}>
        {children}
        <Toaster theme={theme} position="bottom-right" richColors closeButton />
      </QueryClientProvider>
    </ThemeContext.Provider>
  );
}
