import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getT } from "@/i18n/server";

// Page personnelle : rendue à chaque visite (dépend de la session).
export const instant = false;

async function deconnexion() {
  "use server";
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/connexion");
}

export default async function TableauDeBord() {
  const { t } = await getT();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/connexion");

  // Si le script SQL des abonnements n'est pas encore exécuté, on n'affiche simplement pas le plan.
  const { data: plan } = await supabase.rpc("current_plan");

  return (
    <main className="mx-auto max-w-3xl px-6 py-10">
      <div className="flex items-center justify-between">
        <span className="text-lg font-bold tracking-tight">DevisPilot</span>
        <form action={deconnexion}>
          <button className="rounded-lg border border-white/20 px-4 py-2 text-sm hover:bg-white/5">
            {t("common.sign_out")}
          </button>
        </form>
      </div>
      <h1 className="mt-12 text-3xl font-bold">{t("dash.title")}</h1>
      <p className="mt-2 text-gris/70">
        {t("dash.signed_in_as", { email: user.email ?? "" })}
        {plan && (
          <span className="ml-3 rounded-full border border-violet/40 bg-violet/10 px-3 py-1 text-xs font-semibold text-violet">
            {t("dash.plan", { plan: plan === "pro" ? t("dash.plan_pro") : t("dash.plan_free") })}
          </span>
        )}
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <Link
          href="/devis"
          className="rounded-lg bg-violet px-5 py-3 font-semibold hover:bg-violet/85"
        >
          {t("dash.btn_quotes")}
        </Link>
        <Link
          href="/profil"
          className="rounded-lg border border-white/20 px-5 py-3 font-semibold hover:bg-white/5"
        >
          {t("dash.btn_profile")}
        </Link>
        <Link
          href="/clients"
          className="rounded-lg border border-white/20 px-5 py-3 font-semibold hover:bg-white/5"
        >
          {t("dash.btn_clients")}
        </Link>
        <Link
          href="/abonnement"
          className="rounded-lg border border-white/20 px-5 py-3 font-semibold hover:bg-white/5"
        >
          {t("dash.btn_billing")}
        </Link>
      </div>
      <p className="mt-8 rounded-2xl border border-white/10 bg-white/[0.04] p-5 text-gris/70">
        {t("dash.hint")}
      </p>
    </main>
  );
}
