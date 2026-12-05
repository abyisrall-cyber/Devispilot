import { cookies, headers } from "next/headers";
import { isLocale, pickFromAcceptLanguage, translator, type Locale, type Translator } from "./index";

export const LOCALE_COOKIE = "locale";

export async function getLocale(): Promise<Locale> {
  const saved = (await cookies()).get(LOCALE_COOKIE)?.value;
  if (isLocale(saved)) return saved;
  return pickFromAcceptLanguage((await headers()).get("accept-language"));
}

/** Traducteur pour les composants serveur, pages et routes API. */
export async function getT(): Promise<{ t: Translator; locale: Locale }> {
  const locale = await getLocale();
  return { t: translator(locale), locale };
}
