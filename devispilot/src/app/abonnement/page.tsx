import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getT } from "@/i18n/server";
import { intlLocale } from "@/i18n";
import CheckoutButtons, { type PriceOption } from "@/components/CheckoutButtons";

// Page personnelle : rendue à chaque visite (dépend de la session).
export const instant = false;

type Limits = { plan: string; max_quotes: number | null; ai_daily: number; ai_burst: number };

// Calcul dépendant de l'heure, hors du composant (le rendu doit rester « pur »).
function timing(end: Date | null) {
  const now = Date.now();
  return {
    daysLeft: end ? Math.ceil((end.getTime() - now) / 86_400_000) : null,
    expired: end ? end.getTime() <= now : false,
  };
}


export default async function AbonnementPage({ searchParams }: { searchParams: Promise<{ paiement?: string }> }) {
  const { paiement } = await searchParams;
  const { t, locale } = await getT();
  const fmtDate = (iso: string) => new Date(iso).toLocaleDateString(intlLocale(locale));
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/connexion");

  const [planRes, subRes, limitsRes, quotesRes, paymentsRes, pricesRes] = await Promise.all([
    supabase.rpc("current_plan"),
    supabase.from("subscriptions").select("plan, current_period_end").maybeSingle(),
    supabase.from("plan_limits").select("*"),
    supabase.from("quotes").select("id", { count: "exact", head: true }),
    supabase
      .from("payments")
      .select("id, created_at, months, amount, currency, provider")
      .order("created_at", { ascending: false })
      .limit(10),
    supabase.from("plan_prices").select("months, currency, amount").eq("active", true).order("months").order("currency"),
  ]);
  const prices: PriceOption[] = (pricesRes.data ?? []).map((x) => ({ months: x.months, currency: x.currency, amount: Number(x.amount) }));

  const plan: string | null = planRes.data ?? null;
  const limits = (limitsRes.data ?? []) as Limits[];
  const mine = limits.find((l) => l.plan === plan);
  const quotesCount = quotesRes.count ?? 0;
  const sub = subRes.data;
  const end = sub?.current_period_end ? new Date(sub.current_period_end) : null;
  const { daysLeft, expired } = timing(end);

  // Paramètres de l'éditeur du logiciel (jamais de prix inventé : affiché seulement s'il est défini).
  const priceLabel = process.env.PRO_PRICE_LABEL;
  const contact = process.env.BILLING_CONTACT;

  const card = "rounded-2xl border border-white/10 bg-white/[0.04] p-5";
  const proLimits = limits.find((l) => l.plan === "pro");
  const freeLimits = limits.find((l) => l.plan === "free");

  return (
    <main className="mx-auto max-w-3xl px-6 py-10">
      <Link href="/tableau-de-bord" className="text-sm text-gris/60 hover:text-white">
        {t("common.back_dashboard")}
      </Link>
      <h1 className="mt-6 text-3xl font-bold">{t("dash.btn_billing")}</h1>

      {(paiement === "ok" || paiement === "attente" || paiement === "echec") && (
        <p
          role="status"
          className={`mt-6 rounded-2xl border p-4 text-sm ${
            paiement === "ok" ? "border-violet/40 bg-violet/10 text-gris" : paiement === "attente" ? "border-white/20 bg-white/5 text-gris" : "border-red-400/40 bg-red-400/10 text-red-300"
          }`}
        >
          {t(paiement === "ok" ? "billing.result_ok" : paiement === "attente" ? "billing.result_pending" : "billing.result_failed")}
        </p>
      )}

      {!plan || !mine ? (
        <p role="alert" className="mt-8 rounded-2xl border border-red-400/40 bg-red-400/10 p-5 text-sm text-red-300">
          {t("billing.unavailable")} {t("setup.run_before")}
          <code className="mx-1">007_abonnements.sql</code>
          {t("setup.run_after")}
        </p>
      ) : (
        <div className="mt-8 space-y-6">
          <section className={card}>
            <p className="text-sm text-gris/60">{t("billing.your_plan")}</p>
            <p className="mt-1 text-2xl font-bold">{plan === "pro" ? t("dash.plan_pro") : t("dash.plan_free")}</p>
            {plan === "pro" && end && (
              <p className="mt-1 text-gris/80">
                {t("billing.active_until", { date: fmtDate(end.toISOString()) })}
                {daysLeft !== null && daysLeft <= 7 && (
                  <span className="ml-1 text-violet">
                    {daysLeft === 1 ? t("billing.ends_in_one") : t("billing.ends_in_many", { days: daysLeft })}
                  </span>
                )}
              </p>
            )}
            {expired && plan !== "pro" && end && (
              <p className="mt-1 text-gris/80">
                {t("billing.expired", { date: fmtDate(end.toISOString()) })}
              </p>
            )}
            <dl className="mt-4 space-y-1 text-sm text-gris/80">
              <div>
                {t("billing.quotes_label")} <strong className="text-white">{quotesCount}</strong>
                {mine.max_quotes === null ? ` ${t("billing.unlimited")}` : ` / ${mine.max_quotes}`}
              </div>
              <div>
                {t("billing.ai_limit", { n: mine.ai_daily })}
              </div>
            </dl>
          </section>

          <section className="grid gap-4 sm:grid-cols-2">
            <div className={card}>
              <h2 className="font-semibold">{t("dash.plan_free")}</h2>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-gris/80">
                <li>{freeLimits?.max_quotes != null ? t("billing.feat_quotes_max", { n: freeLimits.max_quotes }) : t("billing.feat_quotes_unlimited")}</li>
                <li>{t("billing.feat_pdf")}</li>
                <li>{t("billing.feat_ai", { n: freeLimits?.ai_daily ?? 0 })}</li>
              </ul>
            </div>
            <div className={`${card} border-violet/50`}>
              <h2 className="font-semibold">Pro</h2>
              {priceLabel && <p className="mt-1 text-sm text-violet">{priceLabel}</p>}
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-gris/80">
                <li>{proLimits?.max_quotes != null ? t("billing.feat_quotes_max", { n: proLimits.max_quotes }) : t("billing.feat_quotes_unlimited")}</li>
                <li>{t("billing.feat_pdf")}</li>
                <li>{t("billing.feat_ai", { n: proLimits?.ai_daily ?? 0 })}</li>
              </ul>
            </div>
          </section>

          <section className={card}>
            <h2 className="font-semibold">{plan === "pro" ? t("billing.renew") : t("quotes.upgrade")}</h2>
            {prices.length > 0 ? (
              <CheckoutButtons prices={prices} />
            ) : (
              <p className="mt-2 text-sm text-gris/80">
                {contact ?? t("billing.contact_default")}
              </p>
            )}
            <p className="mt-2 text-xs text-gris/50">
              {t("billing.prepaid_note")}
            </p>
          </section>

          {(paymentsRes.data ?? []).length > 0 && (
            <section className={card}>
              <h2 className="font-semibold">{t("billing.history")}</h2>
              <ul className="mt-2 divide-y divide-white/10 text-sm">
                {(paymentsRes.data ?? []).map((p) => (
                  <li key={p.id} className="flex justify-between py-2 text-gris/80">
                    <span>{t("billing.payment_line", { date: fmtDate(p.created_at), months: p.months })}</span>
                    <span>
                      {p.amount !== null ? `${Number(p.amount).toLocaleString(intlLocale(locale))} ${p.currency ?? ""}` : "—"}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </main>
  );
}
