"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { LANGUAGES } from "@/lib/languages";
import { useI18n } from "@/i18n/client";
import { intlLocale } from "@/i18n";
import { computeTotals, formatMoney, parseNumber, type DiscountType } from "@/lib/quote-math";

export type ItemDraft = { description: string; quantity: string; unit_price: string };

export type QuoteData = {
  id: string;
  number: string;
  status: "brouillon" | "valide";
  client_id: string | null;
  title: string;
  issue_date: string;
  valid_until: string | null;
  currency: string;
  language: string;
  tax_label: string;
  tax_rate: number;
  discount_type: DiscountType;
  discount_value: number;
  notes: string;
  items: ItemDraft[];
};

export type ClientOption = { id: string; name: string; language: string; email?: string };
export type Defaults = { currency: string; tax_label: string; tax_rate: number; language: string };
/** Pré-remplissage venant de l'analyse IA (jamais de prix). */
export type Prefill = { clientId?: string; language?: string; title?: string; notes?: string; items?: ItemDraft[] };

const today = () => new Date().toISOString().slice(0, 10);
const emptyItem = (): ItemDraft => ({ description: "", quantity: "1", unit_price: "" });

export default function QuoteEditor({
  quote,
  clients,
  defaults,
  prefill,
}: {
  quote: QuoteData | null;
  clients: ClientOption[];
  defaults?: Defaults;
  prefill?: Prefill;
}) {
  const router = useRouter();
  const { t, locale } = useI18n();
  const d = defaults ?? { currency: "EUR", tax_label: "TVA", tax_rate: 0, language: "fr" };

  const [id, setId] = useState(quote?.id ?? null);
  const [status, setStatus] = useState<"brouillon" | "valide">(quote?.status ?? "brouillon");
  const [clientId, setClientId] = useState(quote?.client_id ?? prefill?.clientId ?? "");
  const [title, setTitle] = useState(quote?.title ?? prefill?.title ?? "");
  const [issueDate, setIssueDate] = useState(quote?.issue_date ?? today());
  const [validUntil, setValidUntil] = useState(quote?.valid_until ?? "");
  const [taxLabel, setTaxLabel] = useState(quote?.tax_label ?? d.tax_label);
  const [taxRate, setTaxRate] = useState(String(quote?.tax_rate ?? d.tax_rate));
  const [discountType, setDiscountType] = useState<DiscountType>(quote?.discount_type ?? "percent");
  const [discountValue, setDiscountValue] = useState(String(quote?.discount_value ?? 0));
  const [notes, setNotes] = useState(quote?.notes ?? prefill?.notes ?? "");
  const [items, setItems] = useState<ItemDraft[]>(
    quote?.items.length ? quote.items : prefill?.items?.length ? prefill.items : [emptyItem()]
  );
  const currency = quote?.currency ?? d.currency;
  const [language, setLanguage] = useState(quote?.language ?? prefill?.language ?? d.language);
  // Tant que l'utilisateur n'a pas choisi la langue, elle suit celle du client sélectionné.
  const [langTouched, setLangTouched] = useState(Boolean(quote) || Boolean(prefill?.language));

  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string; upgrade?: boolean } | null>(null);

  const locked = status === "valide";
  const totals = computeTotals(
    items.map((i) => ({ quantity: parseNumber(i.quantity), unitPrice: parseNumber(i.unit_price) })),
    discountType,
    parseNumber(discountValue),
    parseNumber(taxRate)
  );
  const missingPrices = items.filter(
    (i) => i.description.trim() && Number.isNaN(parseNumber(i.unit_price))
  ).length;

  const setItem = (idx: number, patch: Partial<ItemDraft>) =>
    setItems((list) => list.map((it, n) => (n === idx ? { ...it, ...patch } : it)));

  /** Contrôles communs. Retourne un message d'erreur ou null. */
  function check(): string | null {
    const filled = items.filter((i) => i.description.trim());
    for (const i of filled) {
      const q = parseNumber(i.quantity);
      const p = parseNumber(i.unit_price);
      if (!(q >= 0)) return t("editor.err_qty", { name: i.description });
      if (!Number.isNaN(p) && p < 0) return t("editor.err_negative_price", { name: i.description });
    }
    const rate = parseNumber(taxRate);
    if (!(rate >= 0 && rate <= 100)) return t("profile.tax_range");
    const dv = parseNumber(discountValue);
    if (!(dv >= 0)) return t("editor.err_discount_positive");
    if (discountType === "percent" && dv > 100) return t("editor.err_discount_max");
    return null;
  }

  /** Enregistre le devis (brouillon ou validé). Retourne l'id ou null. */
  async function persist(nextStatus: "brouillon" | "valide"): Promise<string | null> {
    const supabase = createClient();
    const filled = items.filter((i) => i.description.trim());

    const fields = {
      client_id: clientId || null,
      language,
      title: title.trim(),
      status: nextStatus,
      issue_date: issueDate || today(),
      valid_until: validUntil || null,
      tax_label: taxLabel.trim() || "TVA",
      tax_rate: parseNumber(taxRate) || 0,
      discount_type: discountType,
      discount_value: parseNumber(discountValue) || 0,
      notes: notes.trim(),
      total: totals.total,
    };

    // Une seule opération côté base : devis + lignes enregistrés ensemble, ou rien du tout.
    const { data, error } = await supabase.rpc("save_quote", {
      p_id: id,
      p_fields: { ...fields, currency },
      p_items: filled.map((i) => {
        const p = parseNumber(i.unit_price);
        return {
          description: i.description.trim(),
          quantity: parseNumber(i.quantity),
          unit_price: Number.isNaN(p) ? "" : p,
        };
      }),
    });
    if (error) throw error;
    return data as string;
  }

  async function run(nextStatus: "brouillon" | "valide", okText: string) {
    setMessage(null);
    const problem = check();
    if (problem) return setMessage({ ok: false, text: problem });

    if (nextStatus === "valide") {
      if (!clientId) return setMessage({ ok: false, text: t("editor.need_client") });
      if (!items.some((i) => i.description.trim()))
        return setMessage({ ok: false, text: t("editor.need_item") });
      if (missingPrices > 0)
        return setMessage({
          ok: false,
          text: t("editor.need_prices", { count: missingPrices }),
        });
    }

    setBusy(true);
    try {
      const savedId = await persist(nextStatus);
      setStatus(nextStatus);
      setMessage({ ok: true, text: okText });
      if (!id && savedId) {
        setId(savedId);
        router.replace(`/devis/${savedId}`);
      }
      router.refresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : (err as { message?: string })?.message;
      if (msg?.includes("LIMITE_DEVIS")) {
        setMessage({
          ok: false,
          upgrade: true,
          text: t("editor.limit_reached"),
        });
      } else {
        setMessage({ ok: false, text: t("common.save_failed", { message: msg ?? t("editor.unknown_error") }) });
      }
    } finally {
      setBusy(false);
    }
  }

  async function onDelete() {
    if (!id || !window.confirm(t("editor.confirm_delete"))) return;
    setBusy(true);
    const supabase = createClient();
    const { error } = await supabase.from("quotes").delete().eq("id", id);
    setBusy(false);
    if (error) return setMessage({ ok: false, text: t("common.delete_failed", { message: error.message }) });
    router.push("/devis");
    router.refresh();
  }

  const input =
    "mt-1 w-full rounded-lg border border-white/15 bg-white/5 px-4 py-3 text-white placeholder:text-gris/40 disabled:opacity-60";
  const label = "block text-sm text-gris/70";
  const money = (n: number) => formatMoney(n, currency, intlLocale(locale));

  return (
    <div className="mt-8 space-y-8">
      {locked && (
        <p className="rounded-2xl border border-violet/40 bg-violet/10 p-4 text-sm text-gris">
          {t("editor.locked_before")}<strong>{t("editor.locked_strong")}</strong>{t("editor.locked_after")}
        </p>
      )}

      <fieldset disabled={locked} className="space-y-8">
        <section className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className={label}>
              {t("editor.client")}
              <select
                className={input}
                value={clientId}
                onChange={(e) => {
                  setClientId(e.target.value);
                  const c = clients.find((x) => x.id === e.target.value);
                  if (c && !langTouched) setLanguage(c.language);
                }}
              >
                <option value="" className="text-black">{t("editor.choose")}</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id} className="text-black">{c.name}</option>
                ))}
              </select>
            </label>
            <label className={label}>
              {t("editor.title")}
              <input className={input} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t("editor.title_placeholder")} />
            </label>
            <label className={label}>
              {t("editor.language")}
              <select
                className={input}
                value={language}
                onChange={(e) => {
                  setLanguage(e.target.value);
                  setLangTouched(true);
                }}
              >
                {LANGUAGES.map(([code, name]) => (
                  <option key={code} value={code} className="text-black">{name}</option>
                ))}
              </select>
            </label>
            <label className={label}>
              {t("editor.issue_date")}
              <input type="date" className={input} value={issueDate} onChange={(e) => setIssueDate(e.target.value)} />
            </label>
            <label className={label}>
              {t("editor.valid_until")}
              <input type="date" className={input} value={validUntil} onChange={(e) => setValidUntil(e.target.value)} />
            </label>
          </div>
          {clients.length === 0 && (
            <p className="text-sm text-gris/60">
              {t("editor.no_clients")}
            </p>
          )}
        </section>

        <section className="space-y-3">
          <h2 className="font-semibold">{t("editor.items")}</h2>
          <p className="text-xs text-gris/50">
            {t("editor.prices_note")}
          </p>
          {items.map((it, idx) => {
            const q = parseNumber(it.quantity);
            const p = parseNumber(it.unit_price);
            const line = (Number.isFinite(q) ? q : 0) * (Number.isFinite(p) ? p : 0);
            return (
              <div key={idx} className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
                <label className={label}>
                  {t("editor.description")}
                  <input className={input} value={it.description} onChange={(e) => setItem(idx, { description: e.target.value })} />
                </label>
                <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end">
                  <label className={label}>
                    {t("editor.quantity")}
                    <input inputMode="decimal" className={input} value={it.quantity} onChange={(e) => setItem(idx, { quantity: e.target.value })} />
                  </label>
                  <label className={label}>
                    {t("editor.unit_price", { currency })}
                    <input inputMode="decimal" className={input} value={it.unit_price} onChange={(e) => setItem(idx, { unit_price: e.target.value })} placeholder={t("editor.price_placeholder")} />
                  </label>
                  <p className="pb-3 text-sm text-gris/70">
                    {t("editor.line_total")} <strong className="text-white">{money(line)}</strong>
                  </p>
                  <button
                    type="button"
                    onClick={() => setItems((l) => (l.length > 1 ? l.filter((_, n) => n !== idx) : [emptyItem()]))}
                    className="rounded-lg border border-white/20 px-3 py-3 text-sm hover:bg-white/5"
                    aria-label={t("editor.remove_line_aria")}
                  >
                    {t("editor.remove")}
                  </button>
                </div>
                {it.description.trim() && Number.isNaN(p) && (
                  <p className="mt-2 text-xs text-violet">{t("editor.price_tbd")}</p>
                )}
              </div>
            );
          })}
          <button
            type="button"
            onClick={() => setItems((l) => [...l, emptyItem()])}
            className="rounded-lg border border-white/20 px-4 py-2 text-sm hover:bg-white/5"
          >
            {t("editor.add_item")}
          </button>
        </section>

        <section className="grid gap-4 sm:grid-cols-2">
          <label className={label}>
            {t("editor.discount")}
            <div className="mt-1 flex gap-2">
              <input inputMode="decimal" className={`${input} mt-0`} value={discountValue} onChange={(e) => setDiscountValue(e.target.value)} />
              <select
                className={`${input} mt-0 w-28`}
                value={discountType}
                onChange={(e) => setDiscountType(e.target.value as DiscountType)}
                aria-label={t("editor.discount_type")}
              >
                <option value="percent" className="text-black">%</option>
                <option value="amount" className="text-black">{currency}</option>
              </select>
            </div>
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className={label}>
              {t("editor.tax")}
              <input className={input} value={taxLabel} onChange={(e) => setTaxLabel(e.target.value)} />
            </label>
            <label className={label}>
              {t("editor.rate")}
              <input inputMode="decimal" className={input} value={taxRate} onChange={(e) => setTaxRate(e.target.value)} />
            </label>
          </div>
        </section>

        <label className={label}>
          {t("editor.notes")}
          <textarea rows={3} className={input} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t("editor.notes_placeholder")} />
        </label>
      </fieldset>

      <section className="rounded-2xl bg-white p-5 text-noir">
        <dl className="space-y-1 text-sm">
          <div className="flex justify-between"><dt>{t("editor.subtotal")}</dt><dd>{money(totals.subtotal)}</dd></div>
          {totals.discount > 0 && (
            <div className="flex justify-between"><dt>{t("editor.discount")}</dt><dd>− {money(totals.discount)}</dd></div>
          )}
          <div className="flex justify-between"><dt>{taxLabel || t("editor.tax")} ({parseNumber(taxRate) || 0} %)</dt><dd>{money(totals.tax)}</dd></div>
          <div className="mt-2 flex justify-between border-t border-noir/10 pt-2 text-lg font-bold">
            <dt>{t("editor.total")}</dt><dd>{money(totals.total)}</dd>
          </div>
        </dl>
      </section>

      {message && (
        <p role="status" className={message.ok ? "text-sm text-violet" : "text-sm text-red-400"}>
          {message.text}
          {message.upgrade && (
            <>
              {" "}
              <Link href="/abonnement" className="underline">
                {t("editor.see_billing")}
              </Link>
            </>
          )}
        </p>
      )}

      <div className="flex flex-wrap gap-3">
        {locked && id && (
          <a
            href={`/devis/${id}/pdf`}
            className="rounded-lg bg-violet px-6 py-3 font-semibold hover:bg-violet/85"
          >
            {t("editor.download_pdf")}
          </a>
        )}
        {locked ? (
          <button
            disabled={busy}
            onClick={() => run("brouillon", t("editor.reopened"))}
            className="rounded-lg border border-white/20 px-6 py-3 font-semibold hover:bg-white/5 disabled:opacity-60"
          >
            {t("editor.reopen")}
          </button>
        ) : (
          <>
            <button
              disabled={busy}
              onClick={() => run("brouillon", t("editor.draft_saved"))}
              className="rounded-lg border border-white/20 px-6 py-3 font-semibold hover:bg-white/5 disabled:opacity-60"
            >
              {t("editor.save_draft")}
            </button>
            <button
              disabled={busy}
              onClick={() => run("valide", t("editor.validated"))}
              className="rounded-lg bg-violet px-6 py-3 font-semibold hover:bg-violet/85 disabled:opacity-60"
            >
              {t("editor.validate")}
            </button>
          </>
        )}
        {id && (
          <button
            disabled={busy}
            onClick={onDelete}
            className="rounded-lg border border-red-400/40 px-6 py-3 text-red-300 hover:bg-red-400/10 disabled:opacity-60"
          >
            {t("common.delete")}
          </button>
        )}
      </div>
    </div>
  );
}
