"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { LANGUAGES } from "@/lib/languages";
import { useT } from "@/i18n/client";

export type ClientRow = {
  id: string;
  name: string;
  company: string;
  email: string;
  phone: string;
  address: string;
  country: string;
  language: string;
  notes: string;
};

type Draft = Omit<ClientRow, "id">;

const EMPTY: Draft = {
  name: "",
  company: "",
  email: "",
  phone: "",
  address: "",
  country: "",
  language: "fr",
  notes: "",
};

export default function ClientsManager({ initialClients }: { initialClients: ClientRow[] }) {
  const t = useT();
  const [clients, setClients] = useState(initialClients);
  const [query, setQuery] = useState("");
  const [editingId, setEditingId] = useState<string | "new" | null>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    setDraft((d) => ({ ...d, [key]: value }));

  function openNew() {
    setDraft(EMPTY);
    setEditingId("new");
    setError("");
  }

  function openEdit(c: ClientRow) {
    const { id, ...rest } = c;
    void id;
    setDraft(rest);
    setEditingId(c.id);
    setError("");
  }

  async function refresh() {
    const supabase = createClient();
    const { data } = await supabase.from("clients").select("*").order("name", { ascending: true });
    setClients((data ?? []) as ClientRow[]);
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!draft.name.trim()) return setError(t("clients.name_required"));
    if (draft.email && !/^\S+@\S+\.\S+$/.test(draft.email.trim()))
      return setError(t("clients.email_invalid"));

    setSaving(true);
    const supabase = createClient();
    const payload = {
      name: draft.name.trim(),
      company: draft.company.trim(),
      email: draft.email.trim(),
      phone: draft.phone.trim(),
      address: draft.address.trim(),
      country: draft.country.trim(),
      language: draft.language,
      notes: draft.notes.trim(),
      updated_at: new Date().toISOString(),
    };
    const { error } =
      editingId === "new"
        ? await supabase.from("clients").insert(payload)
        : await supabase.from("clients").update(payload).eq("id", editingId!);
    setSaving(false);
    if (error) return setError(t("common.save_failed", { message: error.message }));
    await refresh();
    setEditingId(null);
  }

  async function onDelete(c: ClientRow) {
    if (!window.confirm(t("clients.confirm_delete", { name: c.name }))) return;
    const supabase = createClient();
    const { error } = await supabase.from("clients").delete().eq("id", c.id);
    if (error) return setError(t("common.delete_failed", { message: error.message }));
    setClients((list) => list.filter((x) => x.id !== c.id));
  }

  const q = query.trim().toLowerCase();
  const shown = q
    ? clients.filter((c) =>
        [c.name, c.company, c.email, c.phone].some((v) => v.toLowerCase().includes(q))
      )
    : clients;

  const input =
    "mt-1 w-full rounded-lg border border-white/15 bg-white/5 px-4 py-3 text-white placeholder:text-gris/40";
  const label = "block text-sm text-gris/70";

  if (editingId) {
    return (
      <form onSubmit={onSubmit} className="mt-8 space-y-4">
        <h2 className="text-xl font-semibold">
          {editingId === "new" ? t("clients.new") : t("clients.edit")}
        </h2>
        <label className={label}>
          {t("clients.name")}
          <input className={input} value={draft.name} onChange={(e) => set("name", e.target.value)} autoFocus />
        </label>
        <label className={label}>
          {t("clients.company")}
          <input className={input} value={draft.company} onChange={(e) => set("company", e.target.value)} />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className={label}>
            {t("clients.email")}
            <input type="email" className={input} value={draft.email} onChange={(e) => set("email", e.target.value)} />
          </label>
          <label className={label}>
            {t("common.phone")}
            <input className={input} value={draft.phone} onChange={(e) => set("phone", e.target.value)} />
          </label>
        </div>
        <label className={label}>
          {t("common.address")}
          <textarea rows={2} className={input} value={draft.address} onChange={(e) => set("address", e.target.value)} />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className={label}>
            {t("common.country")}
            <input className={input} value={draft.country} onChange={(e) => set("country", e.target.value)} />
          </label>
          <label className={label}>
            {t("clients.quote_language")}
            <select className={input} value={draft.language} onChange={(e) => set("language", e.target.value)}>
              {LANGUAGES.map(([code, name]) => (
                <option key={code} value={code} className="text-black">{name}</option>
              ))}
            </select>
          </label>
        </div>
        <label className={label}>
          {t("clients.notes")}
          <textarea rows={3} className={input} value={draft.notes} onChange={(e) => set("notes", e.target.value)} />
        </label>

        {error && <p role="alert" className="text-sm text-red-400">{error}</p>}

        <div className="flex gap-3">
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-violet px-6 py-3 font-semibold hover:bg-violet/85 disabled:opacity-60"
          >
            {saving ? t("common.saving") : t("common.save")}
          </button>
          <button
            type="button"
            onClick={() => setEditingId(null)}
            className="rounded-lg border border-white/20 px-6 py-3 font-semibold hover:bg-white/5"
          >
            {t("common.cancel")}
          </button>
        </div>
      </form>
    );
  }

  return (
    <div className="mt-8">
      <div className="flex flex-col gap-3 sm:flex-row">
        <input
          type="search"
          placeholder={t("clients.search")}
          aria-label={t("clients.search")}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="flex-1 rounded-lg border border-white/15 bg-white/5 px-4 py-3 text-white placeholder:text-gris/40"
        />
        <button
          onClick={openNew}
          className="rounded-lg bg-violet px-5 py-3 font-semibold hover:bg-violet/85"
        >
          {t("clients.add")}
        </button>
      </div>

      {error && <p role="alert" className="mt-4 text-sm text-red-400">{error}</p>}

      {clients.length === 0 ? (
        <p className="mt-8 rounded-2xl border border-white/10 bg-white/[0.04] p-5 text-gris/70">
          {t("clients.empty")}
        </p>
      ) : shown.length === 0 ? (
        <p className="mt-8 text-gris/60">{t("clients.no_results")}</p>
      ) : (
        <ul className="mt-6 space-y-3">
          {shown.map((c) => (
            <li
              key={c.id}
              className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <p className="font-semibold">{c.name}</p>
                <p className="truncate text-sm text-gris/60">
                  {[c.company, c.email, c.phone].filter(Boolean).join(" · ") || t("clients.no_contact")}
                </p>
              </div>
              <div className="flex gap-2 text-sm">
                <button
                  onClick={() => openEdit(c)}
                  className="rounded-lg border border-white/20 px-4 py-2 hover:bg-white/5"
                >
                  {t("common.edit")}
                </button>
                <button
                  onClick={() => onDelete(c)}
                  className="rounded-lg border border-red-400/40 px-4 py-2 text-red-300 hover:bg-red-400/10"
                >
                  {t("common.delete")}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
