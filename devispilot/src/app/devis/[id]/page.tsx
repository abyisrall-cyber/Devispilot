import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import QuoteEditor, { type QuoteData } from "@/components/QuoteEditor";
import { getT } from "@/i18n/server";

// Page personnelle : rendue à chaque visite (dépend de la session).
export const instant = false;

export default async function DevisDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { t } = await getT();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/connexion");

  const { data: quote } = await supabase.from("quotes").select("*").eq("id", id).maybeSingle();
  if (!quote) notFound();

  const [{ data: items }, { data: clients }] = await Promise.all([
    supabase.from("quote_items").select("*").eq("quote_id", id).order("position"),
    supabase.from("clients").select("id, name, language").order("name"),
  ]);

  const data: QuoteData = {
    id: quote.id,
    number: quote.number,
    status: quote.status,
    client_id: quote.client_id,
    title: quote.title,
    issue_date: quote.issue_date,
    valid_until: quote.valid_until,
    currency: quote.currency,
    language: quote.language,
    tax_label: quote.tax_label,
    tax_rate: Number(quote.tax_rate),
    discount_type: quote.discount_type,
    discount_value: Number(quote.discount_value),
    notes: quote.notes,
    items: (items ?? []).map((i) => ({
      description: i.description,
      quantity: String(Number(i.quantity)),
      unit_price: i.unit_price === null ? "" : String(Number(i.unit_price)),
    })),
  };

  return (
    <main className="mx-auto max-w-3xl px-6 py-10">
      <Link href="/devis" className="text-sm text-gris/60 hover:text-white">
        {t("common.back_quotes")}
      </Link>
      <h1 className="mt-6 text-3xl font-bold">{t("quotes.detail_title", { number: quote.number })}</h1>
      <QuoteEditor quote={data} clients={clients ?? []} />
    </main>
  );
}
