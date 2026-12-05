import crypto from "node:crypto";
import { KeyedError } from "@/i18n/errors";
import { BillingConfigError } from "./errors";

// Service de paiement : Flutterwave (API v3, page de paiement hébergée « Standard »).
// Cartes + mobile money francophone (Orange, MTN, Moov, Wave) en XOF/XAF.
// Pour changer de service, remplacer ce fichier : le reste de l'application n'en dépend pas.

const base = () => (process.env.FLW_BASE_URL || "https://api.flutterwave.com").replace(/\/+$/, "");

function secretKey(): string {
  const k = process.env.FLW_SECRET_KEY;
  if (!k) throw new BillingConfigError("FLW_SECRET_KEY manquante");
  return k;
}

/** Le mobile money francophone n'existe qu'en francs CFA ; ailleurs, carte seulement. */
export const paymentOptionsFor = (currency: string) =>
  currency === "XOF" || currency === "XAF" ? "card,mobilemoneyfranco" : "card";

export async function createCheckout(p: {
  txRef: string;
  amount: number;
  currency: string;
  email: string;
  name: string;
  redirectUrl: string;
  title: string;
  description: string;
}): Promise<string> {
  const res = await fetch(`${base()}/v3/payments`, {
    method: "POST",
    headers: { Authorization: `Bearer ${secretKey()}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      tx_ref: p.txRef,
      amount: p.amount,
      currency: p.currency,
      redirect_url: p.redirectUrl,
      payment_options: paymentOptionsFor(p.currency),
      customer: { email: p.email, name: p.name },
      customizations: { title: p.title, description: p.description },
    }),
    signal: AbortSignal.timeout(20_000),
  });
  if (res.status === 401 || res.status === 403) throw new BillingConfigError("Clé Flutterwave refusée");
  if (!res.ok) throw new KeyedError("api.pay_provider_error", { status: res.status });

  const json = await res.json().catch(() => null);
  const link = json?.data?.link;
  // On n'envoie l'utilisateur que vers une adresse sécurisée (http autorisé seulement pour les tests locaux).
  const secure = typeof link === "string" && (link.startsWith("https://") || base().startsWith("http://"));
  if (json?.status !== "success" || !secure) throw new KeyedError("api.pay_provider_error", { status: 502 });
  return link;
}

export type VerifiedTransaction = {
  id: number | string;
  txRef: string;
  status: string;
  amount: number;
  currency: string;
};

/** Interroge Flutterwave directement (jamais confiance au contenu d'un webhook ou d'une URL de retour). */
export async function verifyTransaction(id: string): Promise<VerifiedTransaction | null> {
  const res = await fetch(`${base()}/v3/transactions/${encodeURIComponent(id)}/verify`, {
    headers: { Authorization: `Bearer ${secretKey()}` },
    signal: AbortSignal.timeout(20_000),
  });
  if (res.status === 404) return null;
  if (res.status === 401 || res.status === 403) throw new BillingConfigError("Clé Flutterwave refusée");
  if (!res.ok) throw new KeyedError("api.pay_provider_error", { status: res.status });
  const json = await res.json().catch(() => null);
  const d = json?.data;
  if (json?.status !== "success" || !d) return null;
  return { id: d.id, txRef: String(d.tx_ref ?? ""), status: String(d.status ?? ""), amount: Number(d.amount), currency: String(d.currency ?? "") };
}

/** Le webhook est authentique si l'en-tête verif-hash égale notre code secret (comparaison à temps constant). */
export function isValidWebhookSignature(header: string | null): boolean {
  const expected = process.env.FLW_SECRET_HASH;
  if (!expected || !header) return false;
  const h = (s: string) => crypto.createHash("sha256").update(s).digest();
  return crypto.timingSafeEqual(h(header), h(expected));
}
