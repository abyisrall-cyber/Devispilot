"use client";

import { useRouter } from "next/navigation";
import { useI18n } from "@/i18n/client";
import { LOCALES, LOCALE_NAMES, isLocale } from "@/i18n";

export default function LanguageSwitcher() {
  const { locale, t } = useI18n();
  const router = useRouter();

  function onChange(e: React.ChangeEvent<HTMLSelectElement>) {
    const next = e.target.value;
    if (!isLocale(next)) return;
    document.cookie = `locale=${next}; path=/; max-age=31536000; SameSite=Lax`;
    router.refresh();
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl justify-end px-6 pt-3">
      <label className="text-xs text-gris/50">
        <span className="sr-only">{t("common.language")}</span>
        <select
          value={locale}
          onChange={onChange}
          aria-label={t("common.language")}
          className="rounded-md border border-white/15 bg-white/5 px-2 py-1 text-xs text-gris"
        >
          {LOCALES.map((l) => (
            <option key={l} value={l} className="text-black">
              {LOCALE_NAMES[l]}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
