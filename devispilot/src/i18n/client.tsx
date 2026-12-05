"use client";

import { createContext, useContext, useEffect, useMemo } from "react";
import { translator, type Locale, type Translator } from "./index";

type Ctx = { locale: Locale; t: Translator };
const I18nContext = createContext<Ctx | null>(null);

export function I18nProvider({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  const value = useMemo(() => ({ locale, t: translator(locale) }), [locale]);
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): Ctx {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n doit être utilisé dans <I18nProvider>.");
  return ctx;
}

export const useT = (): Translator => useI18n().t;
