import { renderToBuffer } from "@react-pdf/renderer";
import { createClient } from "@/lib/supabase/server";
import { getT } from "@/i18n/server";
import { QuotePdf, type PdfQuote, type PdfSeller } from "@/lib/pdf/QuotePdf";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { t } = await getT();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return Response.json({ error: t("api.not_signed_in") }, { status: 401 });

  // RLS : seul le propriétaire peut lire ce devis.
  const { data: quote } = await supabase.from("quotes").select("*").eq("id", id).maybeSingle();
  if (!quote) return Response.json({ error: t("api.quote_not_found") }, { status: 404 });
  if (quote.status !== "valide") {
    return Response.json(
      { error: t("api.pdf_needs_validation") },
      { status: 403 }
    );
  }

  const [{ data: items }, { data: client }, { data: profile }] = await Promise.all([
    supabase.from("quote_items").select("*").eq("quote_id", id).order("position"),
    quote.client_id
      ? supabase.from("clients").select("*").eq("id", quote.client_id).maybeSingle()
      : Promise.resolve({ data: null }),
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
  ]);

  // Sécurité : jamais de PDF avec un prix manquant.
  if (!items?.length || items.some((i) => i.unit_price === null)) {
    return Response.json({ error: t("api.pdf_missing_prices") }, { status: 422 });
  }

  // Logo (PNG ou JPG uniquement ; sinon le PDF est généré sans logo).
  let logo: PdfSeller["logo"] = null;
  const path: string | null = profile?.logo_path ?? null;
  if (path && /\.(png|jpe?g)$/i.test(path)) {
    const { data: blob } = await supabase.storage.from("logos").download(path);
    if (blob) {
      logo = {
        data: Buffer.from(await blob.arrayBuffer()),
        format: /\.png$/i.test(path) ? "png" : "jpg",
      };
    }
  }

  const pdfQuote: PdfQuote = {
    number: quote.number,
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
    items: items.map((i) => ({
      description: i.description,
      quantity: Number(i.quantity),
      unit_price: Number(i.unit_price),
    })),
  };
  const seller: PdfSeller = {
    company_name: profile?.company_name ?? "",
    full_name: profile?.full_name ?? "",
    email: profile?.email ?? "",
    phone: profile?.phone ?? "",
    address: profile?.address ?? "",
    country: profile?.country ?? "",
    brand_color: profile?.brand_color ?? "#7c3aed",
    logo,
  };

  // QuotePdf est une fonction pure : on l'appelle directement pour obtenir le <Document>.
  const buffer = await renderToBuffer(
    QuotePdf({ quote: pdfQuote, seller, client: client ?? null })
  );

  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${quote.number}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
