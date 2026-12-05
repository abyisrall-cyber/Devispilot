import { unzipSync } from "fflate";

// Import d'un fichier de messages : texte brut (.txt) ou export de conversation WhatsApp (.txt ou .zip).
// Tout se passe dans le navigateur : le fichier n'est jamais envoyé tel quel au serveur.

export type ChatMessage = { sender: string; text: string };
export type ParsedChat = { messages: ChatMessage[]; senders: string[] };

export const MAX_IMPORT_BYTES = 10 * 1024 * 1024; // 10 Mo
const MAX_UNZIPPED_BYTES = 20 * 1024 * 1024;

export class ImportError extends Error {
  constructor(public code: "type" | "size" | "zip" | "read" | "empty") {
    super(code);
    this.name = "ImportError";
  }
}

const TIME = String.raw`\d{1,2}:\d{2}(?::\d{2})?(?:\s?[APap]\.?[Mm]\.?)?`;
const DATE = String.raw`\d{1,4}[\/.\-]\d{1,2}[\/.\-]\d{1,4}`;
// iPhone : [12/01/2026, 10:32:15] Nom: message
const IOS = new RegExp(String.raw`^\[(${DATE}),?\s+(${TIME})\]\s(.*)$`);
// Android : 12/01/2026, 10:32 - Nom: message
const ANDROID = new RegExp(String.raw`^(${DATE}),?\s+(${TIME})\s[-–]\s(.*)$`);

const MEDIA_OR_DELETED =
  /^(<[^>]*(omitted|omis|omitido|omitida|weggelassen|omesso|omessa)[^>]*>|\(?file attached\)?|(this message was deleted|you deleted this message|ce message a été supprimé|vous avez supprimé ce message)\.?)$/i;

/** Retire les caractères invisibles ajoutés par WhatsApp. */
const clean = (s: string) =>
  s
    .replace(/^\uFEFF/, "")
    .replace(/[\u200e\u200f\u202a-\u202e]/g, "")
    .replace(/[\u202f\u00a0]/g, " ");

export function parseChat(raw: string): ParsedChat {
  const lines = clean(raw).split(/\r?\n/);
  const messages: ChatMessage[] = [];
  let current: ChatMessage | null = null;
  let recognised = 0;

  for (const line of lines) {
    const m = line.match(IOS) ?? line.match(ANDROID);
    if (m) {
      recognised++;
      const rest = m[3];
      const idx = rest.indexOf(": ");
      if (idx === -1) {
        current = null; // message système (« Les messages sont chiffrés… », « X a quitté »)
        continue;
      }
      current = { sender: rest.slice(0, idx).trim(), text: rest.slice(idx + 2) };
      messages.push(current);
    } else if (current) {
      current.text += "\n" + line; // suite d'un message sur plusieurs lignes
    }
  }

  // Aucun horodatage reconnu : c'est du texte libre, pris tel quel.
  if (recognised === 0) {
    const text = clean(raw).trim();
    return text ? { messages: [{ sender: "", text }], senders: [] } : { messages: [], senders: [] };
  }

  const kept = messages
    .map((x) => ({ sender: x.sender, text: x.text.trim() }))
    .filter((x) => x.text && !MEDIA_OR_DELETED.test(x.text));
  const senders = [...new Set(kept.map((x) => x.sender))];
  return { messages: kept, senders };
}

/**
 * Assemble le texte à analyser à partir des expéditeurs choisis.
 * Si trop long, on garde les messages les PLUS RÉCENTS (ordre chronologique conservé).
 */
export function buildText(
  chat: ParsedChat,
  selected: string[],
  maxChars: number
): { text: string; truncated: boolean; count: number } {
  const pool = chat.messages.filter((m) => chat.senders.length === 0 || selected.includes(m.sender));
  const withName = new Set(pool.map((m) => m.sender)).size > 1;
  const fmt = (m: ChatMessage) => (withName && m.sender ? `${m.sender}: ${m.text}` : m.text);

  const out: string[] = [];
  let used = 0;
  let truncated = false;
  for (let i = pool.length - 1; i >= 0; i--) {
    const piece = fmt(pool[i]);
    const cost = piece.length + (out.length ? 1 : 0);
    if (used + cost > maxChars) {
      truncated = true;
      if (out.length === 0) {
        out.unshift(piece.slice(0, maxChars)); // un seul message énorme : on garde son début
        used = maxChars;
      }
      break;
    }
    out.unshift(piece);
    used += cost;
  }
  return { text: out.join("\n"), truncated, count: out.length };
}

/** Lit un fichier choisi par l'utilisateur et retourne son texte. */
export async function readChatFile(file: Blob & { name?: string }): Promise<string> {
  const name = (file.name ?? "").toLowerCase();
  const isZip = name.endsWith(".zip") || file.type === "application/zip" || file.type === "application/x-zip-compressed";
  const isText = name.endsWith(".txt") || file.type === "text/plain";
  if (!isZip && !isText) throw new ImportError("type");
  if (file.size === 0 || file.size > MAX_IMPORT_BYTES) throw new ImportError(file.size === 0 ? "empty" : "size");

  try {
    if (!isZip) return await file.text();

    const files = unzipSync(new Uint8Array(await file.arrayBuffer()), {
      filter: (f) => f.name.toLowerCase().endsWith(".txt") && !f.name.startsWith("__MACOSX") && f.originalSize <= MAX_UNZIPPED_BYTES,
    });
    const entries = Object.entries(files);
    if (entries.length === 0) throw new ImportError("zip");
    // On préfère le fichier de conversation (« _chat.txt » ou « Discussion WhatsApp… »), sinon le plus gros.
    entries.sort((a, b) => {
      const score = (n: string) => (/chat|whatsapp|discussion|conversation/i.test(n) ? 1 : 0);
      return score(b[0]) - score(a[0]) || b[1].length - a[1].length;
    });
    return new TextDecoder("utf-8").decode(entries[0][1]);
  } catch (e) {
    if (e instanceof ImportError) throw e;
    throw new ImportError(isZip ? "zip" : "read");
  }
}
