import { useEffect, useState } from "react";
import { Switch } from "./ui/switch";

const getInitialDarkMode = () => {
  const stored = localStorage.getItem("theme");
  const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  return stored === "dark" || (!stored && prefersDark);
};

const ThemeToggle = () => {
  const [enabled, setEnabled] = useState(getInitialDarkMode);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", enabled);
  }, [enabled]);

  const toggle = () => {
    const newTheme = enabled ? "light" : "dark";
    setEnabled(!enabled);
    localStorage.setItem("theme", newTheme);
  };

  return (
    <div className="flex items-center space-x-2">
      <span className="text-sm">Dark Mode</span>
      <Switch checked={enabled} onCheckedChange={toggle} />
    </div>
  );
};

export default ThemeToggle;
