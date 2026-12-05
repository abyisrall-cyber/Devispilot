import fr, { type MessageKey } from "./fr";
import en from "./en";

export type { MessageKey };

// Pour ajouter une langue : créer src/i18n/xx.ts (copie de en.ts traduite), l'ajouter ci-dessous
// et dans LOCALE_NAMES. TypeScript signale toute clé manquante.
export const LOCALES = ["fr", "en"] as const;
export type Locale = (typeof LOCALES)[number];
export const LOCALE_NAMES: Record<Locale, string> = { fr: "Français", en: "English" };
export const DEFAULT_LOCALE: Locale = "fr";

const dictionaries: Record<Locale, Record<MessageKey, string>> = { fr, en };

export const isLocale = (v: unknown): v is Locale =>
  typeof v === "string" && (LOCALES as readonly string[]).includes(v);

export type Translator = (key: MessageKey, params?: Record<string, string | number>) => string;

export function translator(locale: Locale): Translator {
  const dict = dictionaries[locale];
  return (key, params) => {
    // Clé absente d'une langue : on retombe sur le français plutôt que d'afficher la clé brute.
    let text = dict[key] ?? fr[key] ?? key;
    if (params) {
      for (const [k, v] of Object.entries(params)) text = text.replaceAll(`{${k}}`, String(v));
    }
    return text;
  };
}

/** Langue du navigateur parmi celles disponibles (ordre de préférence), sinon la langue par défaut. */
export function pickFromAcceptLanguage(header: string | null): Locale {
  for (const part of (header ?? "").split(",")) {
    const tag = part.split(";")[0].trim().toLowerCase().split("-")[0];
    if (isLocale(tag)) return tag;
  }
  return DEFAULT_LOCALE;
}

/** Format de date/nombre (Intl) associé à la langue de l'interface. */
export const intlLocale = (l: Locale): string => (l === "fr" ? "fr-FR" : "en-GB");
