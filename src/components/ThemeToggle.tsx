"use client";

import { useSyncExternalStore } from "react";
import { THEME_KEY, type Theme } from "@/lib/theme";
import { Icon } from "./Icon";

const DARK_QUERY = "(prefers-color-scheme: dark)";
const listeners = new Set<() => void>();

/** 직접 고른 적이 있으면 그 값을, 없으면 기기 설정을 따른다. */
function getTheme(): Theme {
  const chosen = document.documentElement.dataset.theme;
  if (chosen === "light" || chosen === "dark") return chosen;
  return matchMedia(DARK_QUERY).matches ? "dark" : "light";
}

function subscribe(listener: () => void) {
  const query = matchMedia(DARK_QUERY);
  listeners.add(listener);
  query.addEventListener("change", listener);
  return () => {
    listeners.delete(listener);
    query.removeEventListener("change", listener);
  };
}

function chooseTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // 저장이 막힌 브라우저에서도 지금 화면은 바뀐다. 다음에 열 때만 기억하지 못한다.
  }
  listeners.forEach((listener) => listener());
}

export function ThemeToggle() {
  const theme = useSyncExternalStore(subscribe, getTheme, () => "light" as Theme);
  const other = theme === "dark" ? "light" : "dark";

  return (
    <button type="button" onClick={() => chooseTheme(other)} className="btn icon-button"
      aria-label={other === "dark" ? "어두운 화면" : "밝은 화면"} title={other === "dark" ? "어두운 화면" : "밝은 화면"}>
      <Icon name={other === "dark" ? "moon" : "sun"} size={19} />
    </button>
  );
}
