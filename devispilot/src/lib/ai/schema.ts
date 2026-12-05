import { KeyedError } from "@/i18n/errors";

// Résultat d'analyse : volontairement SANS aucun champ de prix.
// Toute clé inconnue renvoyée par l'IA (price, unit_price, total…) est ignorée ici.
export type AnalysedItem = { description: string; quantity: number | null };

export type Analysis = {
  client: { name: string; company: string; email: string; phone: string; address: string };
  items: AnalysedItem[];
  missing_info: string[];
  budget_mentions: string[];
  deadline: string;
  detected_language: string;
};

const str = (v: unknown, max: number): string =>
  typeof v === "string" ? v.trim().slice(0, max) : "";

const strList = (v: unknown, maxItems: number, maxLen: number): string[] =>
  Array.isArray(v)
    ? v.map((x) => str(x, maxLen)).filter(Boolean).slice(0, maxItems)
    : [];

/** Extrait et valide le JSON renvoyé par le modèle. Lance une erreur si inutilisable. */
export function parseAnalysis(raw: string): Analysis {
  let text = raw.trim();
  text = text.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/i, "").trim();
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end <= start) throw new KeyedError("api.ai_unreadable");

  let data: Record<string, unknown>;
  try {
    data = JSON.parse(text.slice(start, end + 1));
  } catch {
    throw new KeyedError("api.ai_unreadable");
  }

  const c = (data.client && typeof data.client === "object" ? data.client : {}) as Record<string, unknown>;
  const items: AnalysedItem[] = (Array.isArray(data.items) ? data.items : [])
    .map((it): AnalysedItem | null => {
      if (!it || typeof it !== "object") return null;
      const o = it as Record<string, unknown>;
      const description = str(o.description, 200);
      if (!description) return null;
      const q = typeof o.quantity === "number" ? o.quantity : Number(o.quantity);
      const quantity = Number.isFinite(q) && q > 0 && q <= 1_000_000 ? q : null;
      return { description, quantity };
    })
    .filter((x): x is AnalysedItem => x !== null)
    .slice(0, 30);

  return {
    client: {
      name: str(c.name, 120),
      company: str(c.company, 120),
      email: str(c.email, 160),
      phone: str(c.phone, 40),
      address: str(c.address, 240),
    },
    items,
    missing_info: strList(data.missing_info, 12, 160),
    budget_mentions: strList(data.budget_mentions, 6, 120),
    deadline: str(data.deadline, 120),
    detected_language: str(data.detected_language, 8).toLowerCase(),
  };
}
