import { createClient } from "@/lib/supabase/server";
import { isSameOrigin, siteUrl } from "@/lib/security";
import { createCheckout } from "@/lib/billing/flutterwave";
import { BillingConfigError } from "@/lib/billing/errors";
import { KeyedError } from "@/i18n/errors";
import { getT } from "@/i18n/server";

export const maxDuration = 30;

export async function POST(req: Request) {
  const { t } = await getT();
  if (!isSameOrigin(req)) return Response.json({ error: t("api.origin_forbidden") }, { status: 403 });

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return Response.json({ error: t("api.not_signed_in") }, { status: 401 });

  let body: { months?: unknown; currency?: unknown };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: t("api.invalid_request") }, { status: 400 });
  }
  const months = body.months;
  const currency = body.currency;
  if (typeof months !== "number" || !Number.isInteger(months) || months < 1 || months > 36 ||
      typeof currency !== "string" || !/^[A-Z]{3}$/.test(currency)) {
    return Response.json({ error: t("api.invalid_request") }, { status: 400 });
  }

  // Le PRIX est lu dans la base par la fonction SQL : rien de ce que envoie le navigateur ne le modifie.
  const { data, error } = await supabase.rpc("create_payment_intent", { p_months: months, p_currency: currency });
  if (error) {
    if (error.message.includes("PRIX_INTROUVABLE")) return Response.json({ error: t("api.pay_no_price") }, { status: 404 });
    if (error.message.includes("TROP_DE_TENTATIVES")) return Response.json({ error: t("api.pay_too_many") }, { status: 429 });
    console.error("[checkout]", error.message);
    return Response.json({ error: t("api.unknown_error") }, { status: 500 });
  }
  const intent = Array.isArray(data) ? data[0] : data;
  if (!intent?.id) return Response.json({ error: t("api.unknown_error") }, { status: 500 });

  const { data: profile } = await supabase.from("profiles").select("full_name, company_name").eq("id", user.id).maybeSingle();
  const name = profile?.full_name || profile?.company_name || user.email || "Client";

  try {
    const url = await createCheckout({
      txRef: intent.id,
      amount: Number(intent.amount),
      currency: intent.currency,
      email: user.email ?? "",
      name,
      redirectUrl: `${siteUrl(req)}/abonnement/retour`,
      title: "DevisPilot Pro",
      description: t("billing.checkout_description", { months }),
    });
    return Response.json({ url });
  } catch (err) {
    if (err instanceof BillingConfigError) {
      console.error("[checkout]", err.message);
      return Response.json({ error: t("api.pay_not_configured") }, { status: 503 });
    }
    console.error("[checkout]", err instanceof Error ? err.message : err);
    return Response.json(
      { error: err instanceof KeyedError ? t(err.key, err.params) : t("api.unknown_error") },
      { status: 502 }
    );
  }
}
