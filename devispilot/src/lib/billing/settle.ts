import { createAdminClient } from "@/lib/supabase/admin";
import { verifyTransaction } from "./flutterwave";

export type SettleResult = "paid" | "pending" | "failed" | "ignored";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Règle un paiement : vérifie la transaction auprès du service de paiement, puis, si elle est réussie
 * ET que montant et devise correspondent à l'intention enregistrée, active l'abonnement.
 * Appelée par le webhook ET par la page de retour ; sans danger si exécutée plusieurs fois.
 * Lance une erreur en cas de problème temporaire (le webhook répond alors 500 et le service réessaie).
 */
export async function settleTransaction(transactionId: string): Promise<SettleResult> {
  if (!/^\d{1,20}$/.test(transactionId)) return "ignored";
  const tx = await verifyTransaction(transactionId);
  if (!tx || !UUID.test(tx.txRef)) return "ignored";

  const admin = createAdminClient();

  if (tx.status === "successful") {
    const { error } = await admin.rpc("confirm_payment_intent", {
      p_intent: tx.txRef,
      p_provider_ref: String(tx.id),
      p_amount: tx.amount,
      p_currency: tx.currency,
    });
    if (!error) return "paid";
    if (error.message.includes("INTENTION_INTROUVABLE")) return "ignored";
    if (error.message.includes("MONTANT_INVALIDE")) {
      // Argent reçu mais montant ou devise inattendus : à examiner à la main dans le tableau de bord du service de paiement.
      console.error(`[billing] montant/devise inattendus pour la transaction ${tx.id} (${tx.amount} ${tx.currency}, réf. ${tx.txRef})`);
      return "failed";
    }
    throw new Error(error.message);
  }

  if (tx.status === "failed") {
    const { error } = await admin.rpc("fail_payment_intent", { p_intent: tx.txRef });
    if (error) throw new Error(error.message);
    return "failed";
  }
  return "pending";
}
