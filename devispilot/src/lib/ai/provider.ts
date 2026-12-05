// Fournisseur d'IA interchangeable : tout service « compatible OpenAI »
// (Groq, OpenRouter, Mistral, OpenAI, Ollama…) se règle avec 3 variables d'environnement.
// Ces variables n'existent que côté serveur : la clé n'est jamais envoyée au navigateur.

import { KeyedError } from "@/i18n/errors";

/** Problème de configuration (clé, URL…) : détail dans les logs serveur, message générique pour l'utilisateur. */
export class AiConfigError extends Error {}

export async function callModel(system: string, user: string): Promise<string> {
  const baseUrl = process.env.AI_BASE_URL?.replace(/\/+$/, "");
  const apiKey = process.env.AI_API_KEY;
  const model = process.env.AI_MODEL;
  if (!baseUrl || !apiKey || !model) {
    throw new AiConfigError("Fournisseur d'IA non configuré (AI_BASE_URL, AI_API_KEY, AI_MODEL).");
  }

  const send = async (jsonMode: boolean) =>
    fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model,
        temperature: 0.1,
        max_tokens: 1500,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
        ...(jsonMode ? { response_format: { type: "json_object" } } : {}),
      }),
      signal: AbortSignal.timeout(30_000),
    });

  // Certains fournisseurs refusent le mode JSON : on réessaie sans.
  let res = await send(true);
  if (res.status === 400) res = await send(false);

  if (!res.ok) {
    if (res.status === 401 || res.status === 403) throw new AiConfigError("Clé API refusée par le fournisseur d'IA.");
    if (res.status === 429) throw new KeyedError("api.ai_rate_limited");
    throw new KeyedError("api.ai_provider_error", { status: res.status });
  }
  const json = await res.json();
  const content = json?.choices?.[0]?.message?.content;
  if (typeof content !== "string" || !content.trim()) throw new KeyedError("api.ai_empty");
  return content;
}
