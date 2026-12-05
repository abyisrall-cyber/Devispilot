"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { LANGUAGES } from "@/lib/languages";
import VoiceInput from "@/components/VoiceInput";
import ImportMessages from "@/components/ImportMessages";
import { useT } from "@/i18n/client";
import QuoteEditor, { type ClientOption, type Defaults, type Prefill } from "@/components/QuoteEditor";
import type { Analysis } from "@/lib/ai/schema";

export default function NewQuoteFlow({
  clients: initialClients,
  defaults,
}: {
  clients: ClientOption[];
  defaults: Defaults;
}) {
  const t = useT();
  const [clients, setClients] = useState(initialClients);
  const [text, setText] = useState("");
  const [language, setLanguage] = useState(defaults.language);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [matchedId, setMatchedId] = useState<string | null>(null);
  const [prefill, setPrefill] = useState<Prefill | undefined>(undefined);
  const [version, setVersion] = useState(0); // change → l'éditeur est rechargé avec le pré-remplissage
  const [creating, setCreating] = useState(false);

  function findClient(a: Analysis): string | null {
    const email = a.client.email.toLowerCase();
    const name = a.client.name.toLowerCase();
    const byEmail = email ? clients.find((c) => c.email?.toLowerCase() === email) : undefined;
    const byName = name ? clients.find((c) => c.name.toLowerCase() === name) : undefined;
    return (byEmail ?? byName)?.id ?? null;
  }

  async function analyse() {
    setError("");
    setAnalysis(null);
    if (text.trim().length < 10) return setError(t("flow.err_paste"));
    setLoading(true);
    try {
      const res = await fetch("/api/analyse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, language }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error ?? t("flow.err_failed"));
      const a = json.analysis as Analysis;
      setAnalysis(a);
      setMatchedId(findClient(a));
    } finally {
      setLoading(false);
    }
  }

  function apply() {
    if (!analysis) return;
    const notes = [
      analysis.deadline ? t("flow.deadline_note", { deadline: analysis.deadline }) : "",
    ]
      .filter(Boolean)
      .join("\n");
    setPrefill({
      clientId: matchedId ?? "",
      language,
      notes,
      items: analysis.items.length
        ? analysis.items.map((i) => ({
            description: i.description,
            quantity: i.quantity === null ? "1" : String(i.quantity),
            unit_price: "", // jamais de prix automatique
          }))
        : undefined,
    });
    setVersion((v) => v + 1);
  }

  async function createClientFromAnalysis() {
    if (!analysis?.client.name) return;
    setCreating(true);
    setError("");
    const supabase = createClient();
    const c = analysis.client;
    const { data, error } = await supabase
      .from("clients")
      .insert({
        name: c.name,
        company: c.company,
        email: c.email,
        phone: c.phone,
        address: c.address,
        language,
      })
      .select("id, name, language, email")
      .single();
    setCreating(false);
    if (error) return setError(t("flow.create_client_failed", { message: error.message }));
    setClients((list) => [...list, data as ClientOption].sort((x, y) => x.name.localeCompare(y.name)));
    setMatchedId(data.id as string);
  }

  function addTranscript(t: string) {
    setError("");
    setText((prev) => {
      const joined = prev.trim() ? `${prev.trim()}\n${t}` : t;
      return joined.slice(0, 4000);
    });
  }

  const safeAnalyse = () => analyse().catch((e: Error) => { setLoading(false); setError(e.message); });

  return (
    <>
      <section className="mt-8 rounded-2xl border border-white/10 bg-white/[0.04] p-5">
        <h2 className="font-semibold">{t("flow.title")}</h2>
        <p className="mt-1 text-sm text-gris/60">
          {t("flow.intro")}
        </p>
        <textarea
          rows={5}
          value={text}
          maxLength={4000}
          onChange={(e) => setText(e.target.value)}
          placeholder={t("flow.placeholder")}
          aria-label={t("flow.message_aria")}
          className="mt-3 w-full rounded-lg border border-white/15 bg-white/5 px-4 py-3 text-white placeholder:text-gris/40"
        />
        <label className="mt-3 block text-sm text-gris/70">
          {t("flow.language_label")}
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="mt-1 w-full rounded-lg border border-white/15 bg-white/5 px-4 py-3 text-white sm:w-64"
          >
            {LANGUAGES.map(([code, name]) => (
              <option key={code} value={code} className="text-black">{name}</option>
            ))}
          </select>
        </label>
        <VoiceInput onText={addTranscript} />
        <ImportMessages onText={addTranscript} maxChars={Math.max(200, 4000 - text.length - 1)} />
        <div className="mt-3 flex items-center gap-3">
          <button
            onClick={safeAnalyse}
            disabled={loading}
            className="rounded-lg bg-violet px-5 py-3 font-semibold hover:bg-violet/85 disabled:opacity-60"
          >
            {loading ? t("flow.analysing") : t("flow.analyse")}
          </button>
          <span className="text-xs text-gris/40">{text.length} / 4000</span>
        </div>
        {error && <p role="alert" className="mt-3 text-sm text-red-400">{error}</p>}

        {analysis && (
          <div className="mt-5 space-y-4 border-t border-white/10 pt-5 text-sm">
            <div>
              <p className="font-semibold">{t("flow.client_detected")}</p>
              {analysis.client.name || analysis.client.email ? (
                <>
                  <p className="text-gris/70">
                    {[analysis.client.name, analysis.client.company, analysis.client.email, analysis.client.phone]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  {matchedId ? (
                    <p className="mt-1 text-violet">{t("flow.client_exists")}</p>
                  ) : analysis.client.name ? (
                    <button
                      onClick={createClientFromAnalysis}
                      disabled={creating}
                      className="mt-2 rounded-lg border border-white/20 px-3 py-2 hover:bg-white/5 disabled:opacity-60"
                    >
                      {creating ? t("flow.creating") : t("flow.create_client")}
                    </button>
                  ) : null}
                </>
              ) : (
                <p className="text-gris/60">{t("flow.no_client_info")}</p>
              )}
            </div>

            <div>
              <p className="font-semibold">{t("flow.items_found", { count: analysis.items.length })}</p>
              {analysis.items.length === 0 ? (
                <p className="text-gris/60">{t("flow.no_items")}</p>
              ) : (
                <ul className="list-disc space-y-1 pl-5 text-gris/80">
                  {analysis.items.map((i, n) => (
                    <li key={n}>
                      {i.description} —{" "}
                      {i.quantity === null ? (
                        <span className="text-violet">{t("flow.qty_to_confirm")}</span>
                      ) : (
                        <>{t("flow.qty", { qty: i.quantity })}</>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {analysis.missing_info.length > 0 && (
              <div className="rounded-xl border border-violet/40 bg-violet/10 p-4">
                <p className="font-semibold">{t("flow.missing_info")}</p>
                <ul className="mt-1 list-disc space-y-1 pl-5 text-gris/80">
                  {analysis.missing_info.map((m, n) => (
                    <li key={n}>{m}</li>
                  ))}
                </ul>
              </div>
            )}

            {(analysis.budget_mentions.length > 0 || analysis.deadline) && (
              <p className="text-gris/60">
                {analysis.budget_mentions.length > 0 && <>{t("flow.budget_mentioned", { amounts: analysis.budget_mentions.join(", ") })} </>}
                {analysis.deadline && <>{t("flow.deadline", { deadline: analysis.deadline })}</>}
              </p>
            )}

            <button
              onClick={apply}
              className="rounded-lg bg-violet px-5 py-3 font-semibold hover:bg-violet/85"
            >
              {t("flow.apply")}
            </button>
            <p className="text-xs text-gris/50">
              {t("flow.verify")}
            </p>
          </div>
        )}
      </section>

      <QuoteEditor key={version} quote={null} clients={clients} defaults={defaults} prefill={prefill} />
    </>
  );
}
