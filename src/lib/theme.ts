import { useEffect, useState } from "react";

export type ThemeChoice = "system" | "light" | "dark";

export function applyTheme(choice: ThemeChoice) {
  localStorage.setItem("dojo-theme", JSON.stringify(choice));
  const dark = choice === "dark" || (choice === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
  window.dispatchEvent(new Event("dojo-theme"));
}

export function getThemeChoice(): ThemeChoice {
  try {
    return JSON.parse(localStorage.getItem("dojo-theme") ?? '"system"');
  } catch {
    return "system";
  }
}

export function useIsDark(): boolean {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains("dark"));
  useEffect(() => {
    const update = () => setDark(document.documentElement.classList.contains("dark"));
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const onSystem = () => {
      if (getThemeChoice() === "system") applyTheme("system");
    };
    window.addEventListener("dojo-theme", update);
    mq.addEventListener("change", onSystem);
    return () => {
      window.removeEventListener("dojo-theme", update);
      mq.removeEventListener("change", onSystem);
    };
  }, []);
  return dark;
}
