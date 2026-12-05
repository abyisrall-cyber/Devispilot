"use client";

import { useState } from "react";
import { useT } from "@/i18n/client";
import { buildText, ImportError, parseChat, readChatFile, type ParsedChat } from "@/lib/import/chat";

export default function ImportMessages({
  onText,
  maxChars,
}: {
  onText: (text: string) => void;
  maxChars: number;
}) {
  const t = useT();
  const [chat, setChat] = useState<ParsedChat | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [busy, setBusy] = useState(false);

  function insert(c: ParsedChat, who: string[]) {
    const { text, truncated, count } = buildText(c, who, maxChars);
    if (!text) return setError(t("import.err_empty"));
    onText(text);
    setChat(null);
    setSelected([]);
    setInfo(
      truncated
        ? `${t("import.inserted", { count })} ${t("import.truncated")}`
        : t("import.inserted", { count })
    );
  }

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError("");
    setInfo("");
    setChat(null);
    setBusy(true);
    try {
      const parsed = parseChat(await readChatFile(file));
      if (parsed.messages.length === 0) return setError(t("import.err_empty"));
      // Texte libre ou conversation à une seule personne : on insère directement.
      if (parsed.senders.length <= 1) return insert(parsed, parsed.senders);
      setChat(parsed);
    } catch (err) {
      const code = err instanceof ImportError ? err.code : "read";
      setError(
        code === "type" ? t("import.err_type")
        : code === "size" ? t("import.err_size")
        : code === "zip" ? t("import.err_zip")
        : code === "empty" ? t("import.err_empty")
        : t("import.err_read")
      );
    } finally {
      setBusy(false);
    }
  }

  const toggle = (name: string) =>
    setSelected((s) => (s.includes(name) ? s.filter((x) => x !== name) : [...s, name]));

  return (
    <div className="mt-3">
      <label
        className={`inline-block cursor-pointer rounded-lg border border-white/20 px-4 py-2 text-sm hover:bg-white/5 ${
          busy ? "pointer-events-none opacity-60" : ""
        }`}
      >
        {t("import.button")}
        <input type="file" accept=".txt,.zip,text/plain,application/zip" onChange={onFile} className="sr-only" disabled={busy} />
      </label>

      {chat && (
        <fieldset className="mt-3 rounded-xl border border-white/10 bg-white/[0.04] p-4 text-sm">
          <legend className="px-1 text-gris/80">{t("import.who")}</legend>
          <ul className="space-y-1">
            {chat.senders.map((name) => (
              <li key={name}>
                <label className="flex cursor-pointer items-center gap-2 text-gris/90">
                  <input
                    type="checkbox"
                    checked={selected.includes(name)}
                    onChange={() => toggle(name)}
                    className="h-4 w-4 accent-violet"
                  />
                  {name}
                  <span className="text-xs text-gris/50">
                    ({t("import.messages_count", { count: chat.messages.filter((m) => m.sender === name).length })})
                  </span>
                </label>
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => (selected.length ? insert(chat, selected) : setError(t("import.pick_one")))}
            className="mt-3 rounded-lg bg-violet px-4 py-2 font-semibold hover:bg-violet/85"
          >
            {t("import.insert")}
          </button>
        </fieldset>
      )}

      {error && <p role="alert" className="mt-2 text-sm text-red-400">{error}</p>}
      {info && <p role="status" className="mt-2 text-sm text-violet">{info}</p>}
      <p className="mt-2 text-xs text-gris/40">{t("import.privacy")}</p>
    </div>
  );
}
