import { NextResponse } from "next/server";
import { settleTransaction } from "@/lib/billing/settle";
import { siteUrl } from "@/lib/security";

// Page de retour après le paiement : Flutterwave y ramène l'utilisateur avec ?status=…&transaction_id=…
// On ne croit pas ces paramètres : la transaction est revérifiée auprès du service de paiement.
export async function GET(req: Request) {
  const url = new URL(req.url);
  const status = url.searchParams.get("status");
  const transactionId = url.searchParams.get("transaction_id");
  const go = (result: "ok" | "attente" | "echec") =>
    NextResponse.redirect(new URL(`/abonnement?paiement=${result}`, siteUrl(req)));

  if (status === "cancelled" || status === "failed" || !transactionId) return go("echec");
  try {
    const result = await settleTransaction(transactionId);
    return go(result === "paid" ? "ok" : result === "pending" ? "attente" : "echec");
  } catch (err) {
    console.error("[retour]", err instanceof Error ? err.message : err);
    return go("attente"); // le webhook peut encore confirmer
  }
}
