"use client";

import { createContext, useContext, useEffect, useState, useSyncExternalStore } from "react";

type Locale = "id" | "en";
const Language = createContext<{ locale: Locale; change: (locale: Locale) => void }>({
  locale: "id", change: () => {},
});

function subscribe(listener: () => void) {
  window.addEventListener("storage", listener);
  return () => window.removeEventListener("storage", listener);
}

function savedLocale(): Locale {
  try {
    return localStorage.getItem("babs-language") === "en" ? "en" : "id";
  } catch { return "id"; }
}

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const saved = useSyncExternalStore(subscribe, savedLocale, () => "id" as const);
  const [selection, setLocale] = useState<Locale>();
  const locale = selection ?? saved;
  useEffect(() => { document.documentElement.lang = locale; }, [locale]);

  function change(next: Locale) {
    setLocale(next);
    try { localStorage.setItem("babs-language", next); } catch { /* Session only. */ }
  }
  return <Language.Provider value={{ locale, change }}>{children}</Language.Provider>;
}

export function LanguagePicker() {
  const { locale, change } = useContext(Language);
  return <select className="language" aria-label={locale === "id" ? "Bahasa" : "Language"}
    value={locale} onChange={e => change(e.target.value === "en" ? "en" : "id")}>
    <option value="id" lang="id">ID</option>
    <option value="en" lang="en">EN</option>
  </select>;
}

export function useLanguage() {
  const { locale } = useContext(Language);
  return (id: string, en: string) => locale === "en" ? en : id;
}
