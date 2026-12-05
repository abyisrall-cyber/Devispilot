import type { SupabaseClient } from "@supabase/supabase-js";
import type { MessageKey } from "@/i18n";

/**
 * Protection anti-CSRF des routes POST : si le navigateur indique l'origine de la requête,
 * elle doit être celle de notre propre site.
 */
export function isSameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true; // pas un navigateur : l'authentification par cookie reste exigée
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

/**
 * Compte un appel IA pour l'utilisateur connecté.
 * Les limites dépendent de son plan (table plan_limits) et sont décidées par la base, pas par le client.
 * Retourne la clé du message à afficher si la limite est atteinte (ou si la base n'est pas prête),
 * ou null si l'appel est autorisé. En cas de doute, on refuse (les appels IA coûtent de l'argent).
 */
export async function consumeAiQuota(
  supabase: SupabaseClient,
  kind: "analyse" | "transcription"
): Promise<MessageKey | null> {
  const { data, error } = await supabase.rpc("consume_ai_quota", { p_kind: kind });
  if (error) {
    console.error("[quota]", error.message);
    return "api.quota_unavailable";
  }
  return data === true ? null : "api.quota_exceeded";
}

/**
 * Adresse publique du site (pour les adresses de retour du paiement).
 * En production, définir SITE_URL : on ne se fie alors pas aux en-têtes de la requête.
 */
export function siteUrl(req: Request): string {
  const fixed = process.env.SITE_URL?.replace(/\/+$/, "");
  if (fixed) return fixed;
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? "localhost:3000";
  const proto = req.headers.get("x-forwarded-proto") ?? (/^(localhost|127\.)/.test(host) ? "http" : "https");
  return `${proto}://${host}`;
}
