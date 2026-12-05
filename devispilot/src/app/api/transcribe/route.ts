import { createClient } from "@/lib/supabase/server";
import { consumeAiQuota, isSameOrigin } from "@/lib/security";
import { transcribeAudio, validateAudio } from "@/lib/ai/transcribe";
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

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return Response.json({ error: t("api.invalid_request") }, { status: 400 });
  }

  const file = form.get("audio");
  const problem = validateAudio(file);
  if (problem) return Response.json({ error: t(problem) }, { status: 400 });

  const quotaError = await consumeAiQuota(supabase, "transcription");
  if (quotaError) return Response.json({ error: t(quotaError) }, { status: 429 });

  // L'audio est envoyé au service de transcription puis oublié : rien n'est stocké chez nous.
  const blob = file as Blob;
  const ext = blob.type.includes("mp4") || blob.type.includes("m4a") ? "m4a"
    : blob.type.includes("mpeg") || blob.type.includes("mp3") ? "mp3"
    : blob.type.includes("wav") || blob.type.includes("wave") ? "wav"
    : blob.type.includes("ogg") ? "ogg"
    : blob.type.includes("flac") ? "flac"
    : blob.type.includes("aac") ? "aac"
    : "webm";

  try {
    const text = await transcribeAudio(blob, `note.${ext}`);
    return Response.json({ text });
  } catch (err) {
    if (err instanceof AiConfigError) {
      console.error("[transcribe]", err.message);
      return Response.json({ error: t("api.stt_not_configured") }, { status: 503 });
    }
    console.error("[transcribe]", err instanceof Error ? err.message : err);
    const message = err instanceof KeyedError ? t(err.key, err.params) : t("api.unknown_error");
    return Response.json({ error: message }, { status: 502 });
  }
}
