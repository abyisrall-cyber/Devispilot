import { createClient } from "@/lib/supabase/server";
import { consumeAiQuota, isSameOrigin } from "@/lib/security";
import { analyseRequest, MAX_MESSAGE_LENGTH, LANGUAGE_NAMES } from "@/lib/ai/analyse";
import { AiConfigError } from "@/lib/ai/provider";
import { KeyedError } from "@/i18n/errors";
import { getT } from "@/i18n/server";

// Durée maximale d'exécution (secondes) : l'IA peut être lente. Peut être plafonnée par votre offre Vercel.
export const maxDuration = 60;

export async function POST(req: Request) {
  const { t } = await getT();
  if (!isSameOrigin(req)) return Response.json({ error: t("api.origin_forbidden") }, { status: 403 });

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return Response.json({ error: t("api.not_signed_in") }, { status: 401 });

  let body: { text?: unknown; language?: unknown };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: t("api.invalid_request") }, { status: 400 });
  }

  const text = typeof body.text === "string" ? body.text.trim() : "";
  if (text.length < 10) {
    return Response.json({ error: t("api.paste_message") }, { status: 400 });
  }
  if (text.length > MAX_MESSAGE_LENGTH) {
    return Response.json(
      { error: t("api.message_too_long", { max: MAX_MESSAGE_LENGTH }) },
      { status: 400 }
    );
  }
  const language =
    typeof body.language === "string" && body.language in LANGUAGE_NAMES ? body.language : "fr";


  const quotaError = await consumeAiQuota(supabase, "analyse");
  if (quotaError) return Response.json({ error: t(quotaError) }, { status: 429 });

  try {
    const analysis = await analyseRequest(text, language);
    return Response.json({ analysis });
  } catch (err) {
    if (err instanceof AiConfigError) {
      // Détail technique dans les logs serveur, message simple pour l'utilisateur.
      console.error("[analyse]", err.message);
      return Response.json({ error: t("api.ai_not_configured") }, { status: 503 });
    }
    console.error("[analyse]", err instanceof Error ? err.message : err);
    const message = err instanceof KeyedError ? t(err.key, err.params) : t("api.unknown_error");
    return Response.json({ error: message }, { status: 502 });
  }
}
