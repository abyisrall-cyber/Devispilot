import "server-only";
import { createClient } from "@supabase/supabase-js";
import { BillingConfigError } from "@/lib/billing/errors";

/**
 * Client « administrateur » (clé service_role) : contourne la sécurité par ligne.
 * À n'utiliser QUE côté serveur, pour confirmer un paiement déjà vérifié auprès du service de paiement.
 * Cette clé ne doit jamais avoir NEXT_PUBLIC_ devant ni apparaître dans le navigateur.
 */
export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  // Nouveau nom (clé « secret ») prioritaire ; l'ancien nom (service_role) reste accepté.
  const key = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new BillingConfigError("Clé secrète Supabase manquante (SUPABASE_SECRET_KEY)");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
