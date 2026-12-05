import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getT } from "@/i18n/server";
import ClientsManager, { type ClientRow } from "@/components/ClientsManager";

// Page personnelle : rendue à chaque visite (dépend de la session).
export const instant = false;

export default async function ClientsPage() {
  const { t } = await getT();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/connexion");

  const { data, error } = await supabase
    .from("clients")
    .select("*")
    .order("name", { ascending: true });

  return (
    <main className="mx-auto max-w-3xl px-6 py-10">
      <Link href="/tableau-de-bord" className="text-sm text-gris/60 hover:text-white">
        {t("common.back_dashboard")}
      </Link>
      <h1 className="mt-6 text-3xl font-bold">{t("clients.title")}</h1>

      {error ? (
        <p role="alert" className="mt-8 rounded-2xl border border-red-400/40 bg-red-400/10 p-5 text-sm text-red-300">
          {t("clients.load_error")} {t("setup.run_before")}
          <code className="mx-1">002_clients.sql</code>
          {t("setup.run_after")}
        </p>
      ) : (
        <ClientsManager initialClients={(data ?? []) as ClientRow[]} />
      )}
    </main>
  );
}
