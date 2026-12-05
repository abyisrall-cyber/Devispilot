"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { LANGUAGES } from "@/lib/languages";
import { useT } from "@/i18n/client";

export type Profile = {
  company_name: string;
  full_name: string;
  email: string;
  phone: string;
  address: string;
  country: string;
  currency: string;
  tax_label: string;
  default_tax_rate: number;
  quote_language: string;
  brand_color: string;
  logo_path: string | null;
};

const CURRENCIES = ["EUR", "USD", "GBP", "XOF", "XAF", "MAD", "CAD", "CHF", "BRL", "INR", "CNY", "AED"];
const MAX_LOGO = 1024 * 1024; // 1 Mo
const LOGO_TYPES: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
};

export default function ProfileForm({
  userId,
  profile,
  initialLogoUrl,
}: {
  userId: string;
  profile: Profile;
  initialLogoUrl: string | null;
}) {
  const t = useT();
  const [form, setForm] = useState<Profile>(profile);
  const [logoUrl, setLogoUrl] = useState(initialLogoUrl);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const set = <K extends keyof Profile>(key: K, value: Profile[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  async function onLogo(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const ext = LOGO_TYPES[file.type];
    if (!ext) return setMessage({ ok: false, text: t("profile.logo_format_error") });
    if (file.size > MAX_LOGO) return setMessage({ ok: false, text: t("profile.logo_size_error") });

    setMessage(null);
    const supabase = createClient();
    const path = `${userId}/logo.${ext}`;
    const { error } = await supabase.storage.from("logos").upload(path, file, { upsert: true });
    if (error) return setMessage({ ok: false, text: t("profile.logo_upload_failed", { message: error.message }) });

    // Si l'ancien logo avait une autre extension, on le supprime.
    if (form.logo_path && form.logo_path !== path) {
      await supabase.storage.from("logos").remove([form.logo_path]);
    }
    const { error: dbError } = await supabase
      .from("profiles")
      .update({ logo_path: path, updated_at: new Date().toISOString() })
      .eq("id", userId);
    if (dbError) return setMessage({ ok: false, text: dbError.message });

    set("logo_path", path);
    const { data } = await supabase.storage.from("logos").createSignedUrl(path, 3600);
    setLogoUrl(data?.signedUrl ?? null);
    setMessage({ ok: true, text: t("profile.logo_saved") });
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    if (!/^#[0-9a-fA-F]{6}$/.test(form.brand_color))
      return setMessage({ ok: false, text: t("profile.color_invalid") });
    if (form.default_tax_rate < 0 || form.default_tax_rate > 100)
      return setMessage({ ok: false, text: t("profile.tax_range") });

    setSaving(true);
    const supabase = createClient();
    const { error } = await supabase
      .from("profiles")
      .update({
        company_name: form.company_name.trim(),
        full_name: form.full_name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        address: form.address.trim(),
        country: form.country.trim(),
        currency: form.currency,
        tax_label: form.tax_label.trim() || "TVA",
        default_tax_rate: form.default_tax_rate,
        quote_language: form.quote_language,
        brand_color: form.brand_color,
        updated_at: new Date().toISOString(),
      })
      .eq("id", userId);
    setSaving(false);
    setMessage(
      error
        ? { ok: false, text: t("common.save_failed", { message: error.message }) }
        : { ok: true, text: t("profile.saved") }
    );
  }

  const input =
    "mt-1 w-full rounded-lg border border-white/15 bg-white/5 px-4 py-3 text-white placeholder:text-gris/40";
  const label = "block text-sm text-gris/70";

  return (
    <form onSubmit={onSubmit} className="mt-8 space-y-8">
      <section className="space-y-4">
        <h2 className="font-semibold">{t("profile.sec_identity")}</h2>
        <label className={label}>
          {t("profile.company")}
          <input className={input} value={form.company_name} onChange={(e) => set("company_name", e.target.value)} />
        </label>
        <label className={label}>
          {t("profile.your_name")}
          <input className={input} value={form.full_name} onChange={(e) => set("full_name", e.target.value)} />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className={label}>
            {t("profile.email")}
            <input type="email" className={input} value={form.email} onChange={(e) => set("email", e.target.value)} />
          </label>
          <label className={label}>
            {t("common.phone")}
            <input className={input} value={form.phone} onChange={(e) => set("phone", e.target.value)} />
          </label>
        </div>
        <label className={label}>
          {t("common.address")}
          <textarea rows={2} className={input} value={form.address} onChange={(e) => set("address", e.target.value)} />
        </label>
        <label className={label}>
          {t("common.country")}
          <input className={input} value={form.country} onChange={(e) => set("country", e.target.value)} />
        </label>
      </section>

      <section className="space-y-4">
        <h2 className="font-semibold">{t("profile.sec_quotes")}</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className={label}>
            {t("profile.currency")}
            <select className={input} value={form.currency} onChange={(e) => set("currency", e.target.value)}>
              {CURRENCIES.map((c) => (
                <option key={c} value={c} className="text-black">{c}</option>
              ))}
            </select>
          </label>
          <label className={label}>
            {t("profile.default_language")}
            <select className={input} value={form.quote_language} onChange={(e) => set("quote_language", e.target.value)}>
              {LANGUAGES.map(([code, name]) => (
                <option key={code} value={code} className="text-black">{name}</option>
              ))}
            </select>
          </label>
          <label className={label}>
            {t("profile.tax_label")}
            <input className={input} value={form.tax_label} onChange={(e) => set("tax_label", e.target.value)} />
          </label>
          <label className={label}>
            {t("profile.tax_rate")}
            <input
              type="number"
              min={0}
              max={100}
              step="0.01"
              className={input}
              value={form.default_tax_rate}
              onChange={(e) => set("default_tax_rate", Number(e.target.value))}
            />
          </label>
        </div>
        <p className="text-xs text-gris/50">
          {t("profile.tax_note")}
        </p>
      </section>

      <section className="space-y-4">
        <h2 className="font-semibold">{t("profile.sec_appearance")}</h2>
        <div className="flex flex-wrap items-center gap-6">
          <div className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-xl border border-white/15 bg-white">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {logoUrl ? <img src={logoUrl} alt={t("profile.logo_alt")} className="max-h-full max-w-full object-contain" /> : <span className="text-xs text-noir/40">{t("profile.no_logo")}</span>}
          </div>
          <label className={label}>
            {t("profile.logo_label")}
            <input type="file" accept="image/png,image/jpeg" onChange={onLogo} className="mt-1 block text-sm" />
          </label>
        </div>
        <label className={label}>
          {t("profile.main_color")}
          <div className="mt-1 flex items-center gap-3">
            <input
              type="color"
              value={form.brand_color}
              onChange={(e) => set("brand_color", e.target.value)}
              className="h-11 w-16 cursor-pointer rounded bg-transparent"
              aria-label={t("profile.pick_color")}
            />
            <input
              className={`${input} mt-0 max-w-[9rem]`}
              value={form.brand_color}
              onChange={(e) => set("brand_color", e.target.value)}
            />
          </div>
        </label>
      </section>

      {message && (
        <p role="status" className={message.ok ? "text-sm text-violet" : "text-sm text-red-400"}>
          {message.text}
        </p>
      )}

      <button
        type="submit"
        disabled={saving}
        className="rounded-lg bg-violet px-6 py-3 font-semibold hover:bg-violet/85 disabled:opacity-60"
      >
        {saving ? t("common.saving") : t("profile.save")}
      </button>
    </form>
  );
}
