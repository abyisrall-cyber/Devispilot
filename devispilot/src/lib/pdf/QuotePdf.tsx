import { Document, Page, View, Text, Image, StyleSheet } from "@react-pdf/renderer";
import { computeTotals, type DiscountType } from "@/lib/quote-math";
import { labelsFor, localeFor, isRtl } from "./labels";
import { fontFamilyFor } from "./fonts";

export type PdfQuote = {
  number: string;
  title: string;
  issue_date: string;
  valid_until: string | null;
  currency: string;
  language: string;
  tax_label: string;
  tax_rate: number;
  discount_type: DiscountType;
  discount_value: number;
  notes: string;
  items: { description: string; quantity: number; unit_price: number }[];
};

export type PdfSeller = {
  company_name: string;
  full_name: string;
  email: string;
  phone: string;
  address: string;
  country: string;
  brand_color: string;
  logo: { data: Buffer; format: "png" | "jpg" } | null;
};

export type PdfClient = {
  name: string;
  company: string;
  email: string;
  phone: string;
  address: string;
  country: string;
} | null;

/** Texte lisible (noir ou blanc) sur la couleur de marque. */
function readableOn(hex: string): string {
  const h = /^#[0-9a-fA-F]{6}$/.test(hex) ? hex : "#7c3aed";
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const lum = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  return lum > 0.45 ? "#111111" : "#ffffff";
}

export function QuotePdf({ quote, seller, client }: { quote: PdfQuote; seller: PdfSeller; client: PdfClient }) {
  const t = labelsFor(quote.language);
  const locale = localeFor(quote.language);
  const brand = /^#[0-9a-fA-F]{6}$/.test(seller.brand_color) ? seller.brand_color : "#7c3aed";
  const onBrand = readableOn(brand);
  const rtl = isRtl(quote.language);
  const start = rtl ? "right" : "left";
  const end = rtl ? "left" : "right";
  const row = rtl ? "row-reverse" : "row";
  // Texte libre en arabe : marque RTL invisible pour que le point final se place à gauche.
  const free = (text: string) => (rtl ? `${text}\u200F` : text);

  // Code devise (EUR, XOF…) : les polices PDF standard n'affichent pas tous les symboles.
  const money = (n: number) => {
    try {
      return new Intl.NumberFormat(locale, { style: "currency", currency: quote.currency, currencyDisplay: "code" })
        .format(n)
        .replace(/[\u200e\u200f\u061c]/g, "")
        .replace(/[\u202f\u00a0]/g, " ");
    } catch {
      return `${n.toFixed(2)} ${quote.currency}`;
    }
  };
  const date = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString(locale);

  const totals = computeTotals(
    quote.items.map((i) => ({ quantity: i.quantity, unitPrice: i.unit_price })),
    quote.discount_type,
    quote.discount_value,
    quote.tax_rate
  );

  const s = StyleSheet.create({
    page: { padding: 40, paddingBottom: 60, fontSize: 10, fontFamily: fontFamilyFor(quote.language), color: "#1f1f24", textAlign: start, direction: rtl ? "rtl" : "ltr" },
    head: { flexDirection: row, justifyContent: "space-between", marginBottom: 28 },
    sellerBox: { alignItems: rtl ? "flex-end" : "flex-start" },
    logo: { width: 70, height: 70, objectFit: "contain", marginBottom: 8 },
    company: { fontSize: 15, fontWeight: "bold" },
    muted: { color: "#6b7280", marginTop: 2 },
    titleBox: { alignItems: rtl ? "flex-start" : "flex-end" },
    title: { fontSize: 26, fontWeight: "bold", color: brand },
    bold: { fontWeight: "bold" },
    band: { height: 3, backgroundColor: brand, marginBottom: 20 },
    parties: { flexDirection: row, justifyContent: "space-between", marginBottom: 24 },
    partyBox: { alignItems: rtl ? "flex-end" : "flex-start" },
    label: { fontSize: 8, color: "#6b7280", marginBottom: 4 },
    thead: { flexDirection: row, backgroundColor: brand, color: onBrand, padding: 8, fontWeight: "bold" },
    row: { flexDirection: row, padding: 8, borderBottomWidth: 1, borderBottomColor: "#e5e7eb" },
    cDesc: { flex: 1, paddingHorizontal: 4, textAlign: start },
    cQty: { width: 50, textAlign: end },
    cPrice: { width: 95, textAlign: end },
    cTotal: { width: 95, textAlign: end },
    totals: { marginTop: 14, alignSelf: rtl ? "flex-start" : "flex-end", width: 240 },
    tRow: { flexDirection: row, justifyContent: "space-between", paddingVertical: 3 },
    tFinal: { flexDirection: row, justifyContent: "space-between", padding: 8, marginTop: 6, backgroundColor: brand, color: onBrand, fontWeight: "bold", fontSize: 12 },
    notes: { marginTop: 28 },
    footer: { position: "absolute", left: 40, right: 40, bottom: 24, flexDirection: row, justifyContent: "space-between", fontSize: 8, color: "#9ca3af" },
  });

  const sellerLines = [seller.full_name, seller.address, seller.country, seller.email, seller.phone].filter(Boolean);
  const clientLines = client
    ? [client.company, client.address, client.country, client.email, client.phone].filter(Boolean)
    : [];

  return (
    <Document title={`${t.quote} ${quote.number}`} author={seller.company_name || seller.full_name}>
      <Page size="A4" style={s.page}>
        <View style={s.head}>
          <View style={s.sellerBox}>
            {/* Image de @react-pdf/renderer (pas une balise HTML) : pas d'attribut alt. */}
            {/* eslint-disable-next-line jsx-a11y/alt-text */}
            {seller.logo && <Image src={seller.logo} style={s.logo} />}
            <Text style={s.company}>{seller.company_name || seller.full_name}</Text>
            {sellerLines.map((l, i) => (
              <Text key={i} style={s.muted}>{l}</Text>
            ))}
          </View>
          <View style={s.titleBox}>
            <Text style={s.title}>{t.quote}</Text>
            <Text style={s.bold}>{t.number} {quote.number}</Text>
            <Text style={s.muted}>{t.issued} : {date(quote.issue_date)}</Text>
            {quote.valid_until && <Text style={s.muted}>{t.validUntil} : {date(quote.valid_until)}</Text>}
          </View>
        </View>

        <View style={s.band} />

        <View style={s.parties}>
          <View style={s.partyBox}>
            <Text style={s.label}>{t.billedTo}</Text>
            <Text style={s.bold}>{client?.name ?? "—"}</Text>
            {clientLines.map((l, i) => (
              <Text key={i} style={s.muted}>{l}</Text>
            ))}
          </View>
          {quote.title ? (
            <View style={[s.partyBox, { maxWidth: 220 }]}>
              <Text style={s.label}>{t.subject}</Text>
              <Text style={s.bold}>{free(quote.title)}</Text>
            </View>
          ) : null}
        </View>

        <View style={s.thead} fixed>
          <Text style={s.cDesc}>{t.description}</Text>
          <Text style={s.cQty}>{t.qty}</Text>
          <Text style={s.cPrice}>{t.unitPrice}</Text>
          <Text style={s.cTotal}>{t.amount}</Text>
        </View>
        {quote.items.map((it, i) => (
          <View key={i} style={s.row} wrap={false}>
            <Text style={s.cDesc}>{free(it.description)}</Text>
            <Text style={s.cQty}>{it.quantity.toLocaleString(locale)}</Text>
            <Text style={s.cPrice}>{money(it.unit_price)}</Text>
            <Text style={s.cTotal}>{money(Math.round((it.quantity * it.unit_price + Number.EPSILON) * 100) / 100)}</Text>
          </View>
        ))}

        <View style={s.totals} wrap={false}>
          <View style={s.tRow}><Text>{t.subtotal}</Text><Text>{money(totals.subtotal)}</Text></View>
          {totals.discount > 0 && (
            <View style={s.tRow}>
              <Text>{t.discount}{quote.discount_type === "percent" ? ` (${quote.discount_value} %)` : ""}</Text>
              <Text>- {money(totals.discount)}</Text>
            </View>
          )}
          <View style={s.tRow}><Text>{quote.tax_label} ({quote.tax_rate} %)</Text><Text>{money(totals.tax)}</Text></View>
          <View style={s.tFinal}><Text>{t.total}</Text><Text>{money(totals.total)}</Text></View>
        </View>

        {quote.notes ? (
          <View style={s.notes} wrap={false}>
            <Text style={s.label}>{t.notes}</Text>
            <Text style={s.muted}>{free(quote.notes)}</Text>
          </View>
        ) : null}

        <View style={s.footer} fixed>
          <Text>{seller.company_name || seller.full_name} · {quote.number}</Text>
          <Text render={({ pageNumber, totalPages }) => t.page(pageNumber, totalPages)} />
        </View>
      </Page>
    </Document>
  );
}
