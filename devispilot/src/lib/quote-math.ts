export type DiscountType = "percent" | "amount";

export type Totals = {
  subtotal: number;
  discount: number;
  taxable: number;
  tax: number;
  total: number;
};

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/** Convertit un texte saisi ("12,5") en nombre. Vide ou invalide → NaN. */
export function parseNumber(value: string): number {
  const v = value.trim().replace(",", ".");
  return v === "" ? NaN : Number(v);
}

export function computeTotals(
  lines: { quantity: number; unitPrice: number }[],
  discountType: DiscountType,
  discountValue: number,
  taxRate: number
): Totals {
  const subtotal = round2(
    lines.reduce((sum, l) => {
      const q = Number.isFinite(l.quantity) ? l.quantity : 0;
      const p = Number.isFinite(l.unitPrice) ? l.unitPrice : 0;
      return sum + round2(q * p);
    }, 0)
  );
  const dv = Number.isFinite(discountValue) && discountValue > 0 ? discountValue : 0;
  const discount =
    discountType === "percent"
      ? round2((subtotal * Math.min(dv, 100)) / 100)
      : Math.min(round2(dv), subtotal);
  const taxable = round2(subtotal - discount);
  const rate = Number.isFinite(taxRate) && taxRate > 0 ? Math.min(taxRate, 100) : 0;
  const tax = round2((taxable * rate) / 100);
  return { subtotal, discount, taxable, tax, total: round2(taxable + tax) };
}

export function formatMoney(amount: number, currency: string, locale = "fr-FR"): string {
  try {
    return new Intl.NumberFormat(locale, { style: "currency", currency }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
}
