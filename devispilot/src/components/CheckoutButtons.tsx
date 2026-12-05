"use client";

import { useState } from "react";
import { useI18n } from "@/i18n/client";
import { intlLocale } from "@/i18n";
import { formatMoney } from "@/lib/quote-math";

export type PriceOption = { months: number; currency: string; amount: number };

export default function CheckoutButtons({ prices }: { prices: PriceOption[] }) {
  const { t, locale } = useI18n();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function pay(p: PriceOption) {
    const key = `${p.months}-${p.currency}`;
    setBusy(key);
    setError("");
    try {
      const res = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ months: p.months, currency: p.currency }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || typeof json.url !== "string") throw new Error(json.error ?? t("billing.pay_error"));
      window.location.assign(json.url); // page de paiement hébergée par le service de paiement
    } catch (e) {
      setError(e instanceof Error ? e.message : t("billing.pay_error"));
      setBusy(null);
    }
  }

  return (
    <div className="mt-3">
      <p className="text-sm text-gris/80">{t("billing.pay_title")}</p>
      <div className="mt-2 flex flex-wrap gap-3">
        {prices.map((p) => {
          const key = `${p.months}-${p.currency}`;
          return (
            <button
              key={key}
              onClick={() => pay(p)}
              disabled={busy !== null}
              className="rounded-lg bg-violet px-5 py-3 font-semibold hover:bg-violet/85 disabled:opacity-60"
            >
              {busy === key
                ? t("billing.pay_redirecting")
                : t("billing.pay_term", { months: p.months, amount: formatMoney(p.amount, p.currency, intlLocale(locale)) })}
            </button>
          );
        })}
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-red-400">{error}</p>}
      <p className="mt-3 text-xs text-gris/50">{t("billing.pay_methods")}</p>
    </div>
  );
}
