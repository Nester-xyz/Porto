import { useEffect, useState } from "react";

const THEME_KEY = "theme";

const getInitialDarkMode = (): boolean => {
  try {
    const stored = localStorage.getItem(THEME_KEY);
    if (stored === "dark") return true;
    if (stored === "light") return false;
  } catch {
    // Storage unavailable: fall through to the system preference.
  }
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
};

export const useTheme = () => {
  const [dark, setDark] = useState(getInitialDarkMode);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);

  const toggle = () => {
    const next = !dark;
    setDark(next);
    try {
      localStorage.setItem(THEME_KEY, next ? "dark" : "light");
    } catch {
      // Non-fatal: the choice just won't be remembered.
    }
  };

  return { dark, toggle };
};
