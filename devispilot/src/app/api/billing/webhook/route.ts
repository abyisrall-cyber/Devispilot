import { isValidWebhookSignature } from "@/lib/billing/flutterwave";
import { settleTransaction } from "@/lib/billing/settle";

export const maxDuration = 30;

// Notification envoyée par Flutterwave quand un paiement aboutit.
// Ni connexion ni contrôle d'origine ici : l'authenticité vient du code secret (verif-hash)
// ET de la vérification de la transaction directement auprès de Flutterwave.
export async function POST(req: Request) {
  if (!isValidWebhookSignature(req.headers.get("verif-hash"))) {
    return Response.json({ error: "Signature invalide." }, { status: 401 });
  }
  let payload: { event?: string; data?: { id?: number | string } };
  try {
    payload = await req.json();
  } catch {
    return Response.json({ error: "Requête invalide." }, { status: 400 });
  }
  if (payload.event !== "charge.completed" || payload.data?.id == null) {
    return Response.json({ ok: true, ignored: true });
  }
  try {
    const result = await settleTransaction(String(payload.data.id));
    return Response.json({ ok: true, result });
  } catch (err) {
    // Problème temporaire : on répond 500 pour que Flutterwave renvoie la notification plus tard.
    console.error("[webhook]", err instanceof Error ? err.message : err);
    return Response.json({ error: "Réessayer plus tard." }, { status: 500 });
  }
}
