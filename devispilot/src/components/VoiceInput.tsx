"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "@/i18n/client";

const MAX_SECONDS = 120;
const MAX_BYTES = 4 * 1024 * 1024;
const MIME_CANDIDATES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];

export default function VoiceInput({ onText }: { onText: (text: string) => void }) {
  const t = useT();
  const [state, setState] = useState<"idle" | "recording" | "transcribing">("idle");
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState("");
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  function cleanup() {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }
  // Coupe le micro si l'utilisateur quitte la page.
  useEffect(() => cleanup, []);

  async function send(blob: Blob, filename: string) {
    setState("transcribing");
    setError("");
    try {
      const body = new FormData();
      body.append("audio", blob, filename);
      const res = await fetch("/api/transcribe", { method: "POST", body });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error ?? t("voice.failed"));
      onText(json.text as string);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("voice.failed"));
    } finally {
      setState("idle");
    }
  }

  async function start() {
    setError("");
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      return setError(t("voice.unsupported"));
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mime = MIME_CANDIDATES.find((m) => MediaRecorder.isTypeSupported(m));
      const recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        cleanup();
        const type = recorder.mimeType || mime || "audio/webm";
        const blob = new Blob(chunksRef.current, { type });
        if (blob.size === 0) {
          setState("idle");
          return setError(t("voice.no_sound"));
        }
        if (blob.size > MAX_BYTES) {
          setState("idle");
          return setError(t("voice.too_big"));
        }
        void send(blob, `note.${type.includes("mp4") ? "m4a" : type.includes("ogg") ? "ogg" : "webm"}`);
      };
      recorderRef.current = recorder;
      recorder.start();
      setSeconds(0);
      setState("recording");
      timerRef.current = setInterval(() => {
        setSeconds((s) => {
          if (s + 1 >= MAX_SECONDS) recorderRef.current?.stop();
          return s + 1;
        });
      }, 1000);
    } catch (e) {
      cleanup();
      const denied = e instanceof DOMException && (e.name === "NotAllowedError" || e.name === "SecurityError");
      setError(
        denied
          ? t("voice.mic_denied")
          : t("voice.cannot_start")
      );
    }
  }

  function stop() {
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
  }

  function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > MAX_BYTES) return setError(t("voice.file_too_big"));
    void send(file, file.name);
  }

  const mm = String(Math.floor(seconds / 60)).padStart(2, "0");
  const ss = String(seconds % 60).padStart(2, "0");
  const btn = "rounded-lg border border-white/20 px-4 py-2 text-sm hover:bg-white/5 disabled:opacity-60";

  return (
    <div className="mt-3">
      <div className="flex flex-wrap items-center gap-3">
        {state === "recording" ? (
          <button onClick={stop} className="rounded-lg bg-red-500 px-4 py-2 text-sm font-semibold hover:bg-red-500/85">
            {t("voice.stop", { time: `${mm}:${ss}` })}
          </button>
        ) : (
          <button onClick={start} disabled={state === "transcribing"} className={btn}>
            {t("voice.record")}
          </button>
        )}
        <label className={`${btn} cursor-pointer ${state !== "idle" ? "pointer-events-none opacity-60" : ""}`}>
          {t("voice.import")}
          <input type="file" accept="audio/*" onChange={onFile} className="sr-only" disabled={state !== "idle"} />
        </label>
        {state === "transcribing" && <span className="text-sm text-gris/70" role="status">{t("voice.transcribing")}</span>}
        {state === "recording" && <span className="text-sm text-gris/70" role="status">{t("voice.speak")}</span>}
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-red-400">{error}</p>}
      <p className="mt-2 text-xs text-gris/40">
        {t("voice.privacy")}
      </p>
    </div>
  );
}
