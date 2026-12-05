import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import NewQuoteFlow from "@/components/NewQuoteFlow";
import { getT } from "@/i18n/server";

// Page personnelle : rendue à chaque visite (dépend de la session).
export const instant = false;

export default async function NouveauDevis() {
  const { t } = await getT();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/connexion");

  const [{ data: profile }, { data: clients }] = await Promise.all([
    supabase
      .from("profiles")
      .select("currency, tax_label, default_tax_rate, quote_language")
      .eq("id", user.id)
      .maybeSingle(),
    supabase.from("clients").select("id, name, language, email").order("name"),
  ]);

  return (
    <main className="mx-auto max-w-3xl px-6 py-10">
      <Link href="/devis" className="text-sm text-gris/60 hover:text-white">
        {t("common.back_quotes")}
      </Link>
      <h1 className="mt-6 text-3xl font-bold">{t("quotes.new")}</h1>
      <NewQuoteFlow
        clients={clients ?? []}
        defaults={{
          currency: profile?.currency ?? "EUR",
          tax_label: profile?.tax_label ?? "TVA",
          tax_rate: Number(profile?.default_tax_rate ?? 0),
          language: profile?.quote_language ?? "fr",
        }}
      />
    </main>
  );
}
