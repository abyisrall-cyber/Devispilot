import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { formatMoney } from "@/lib/quote-math";
import { getT } from "@/i18n/server";
import { intlLocale } from "@/i18n";

// Page personnelle : rendue à chaque visite (dépend de la session).
export const instant = false;

type Row = {
  id: string;
  number: string;
  title: string;
  status: string;
  issue_date: string;
  currency: string;
  total: number;
  clients: { name: string } | null;
};

export default async function DevisPage() {
  const { t, locale } = await getT();
  const loc = intlLocale(locale);
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/connexion");

  const { data, error } = await supabase
    .from("quotes")
    .select("id, number, title, status, issue_date, currency, total, clients(name)")
    .order("created_at", { ascending: false });
  const quotes = (data ?? []) as unknown as Row[];

  // Limite du plan (affichée seulement si elle existe et que le script d'abonnement est installé).
  const { data: plan } = await supabase.rpc("current_plan");
  const { data: limit } = plan
    ? await supabase.from("plan_limits").select("max_quotes").eq("plan", plan).maybeSingle()
    : { data: null };
  const maxQuotes: number | null = limit?.max_quotes ?? null;

  return (
    <main className="mx-auto max-w-3xl px-6 py-10">
      <Link href="/tableau-de-bord" className="text-sm text-gris/60 hover:text-white">
        {t("common.back_dashboard")}
      </Link>
      <div className="mt-6 flex items-center justify-between gap-4">
        <h1 className="text-3xl font-bold">{t("quotes.title")}</h1>
        <Link
          href="/devis/nouveau"
          className="rounded-lg bg-violet px-5 py-3 font-semibold hover:bg-violet/85"
        >
          {t("quotes.new")}
        </Link>
      </div>

      {maxQuotes !== null && (
        <p className="mt-3 text-sm text-gris/60">
          {t("quotes.usage", { count: quotes.length, max: maxQuotes })}{" "}
          <Link href="/abonnement" className="text-white underline">
            {t("quotes.upgrade")}
          </Link>
        </p>
      )}

      {error ? (
        <p role="alert" className="mt-8 rounded-2xl border border-red-400/40 bg-red-400/10 p-5 text-sm text-red-300">
          {t("quotes.load_error")} {t("setup.run_before")}
          <code className="mx-1">003_devis.sql</code>
          {t("setup.run_after")}
        </p>
      ) : quotes.length === 0 ? (
        <p className="mt-8 rounded-2xl border border-white/10 bg-white/[0.04] p-5 text-gris/70">
          {t("quotes.empty")}
        </p>
      ) : (
        <ul className="mt-8 space-y-3">
          {quotes.map((q) => (
            <li key={q.id}>
              <Link
                href={`/devis/${q.id}`}
                className="flex items-center justify-between gap-4 rounded-2xl border border-white/10 bg-white/[0.04] p-4 hover:bg-white/[0.07]"
              >
                <div className="min-w-0">
                  <p className="font-semibold">
                    {q.number}
                    {q.title ? ` – ${q.title}` : ""}
                  </p>
                  <p className="truncate text-sm text-gris/60">
                    {q.clients?.name ?? t("quotes.no_client")} ·{" "}
                    {new Date(q.issue_date).toLocaleDateString(loc)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-semibold">{formatMoney(Number(q.total), q.currency, loc)}</p>
                  <span
                    className={`text-xs ${q.status === "valide" ? "text-violet" : "text-gris/50"}`}
                  >
                    {q.status === "valide" ? t("quotes.status_valid") : t("quotes.status_draft")}
                  </span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
