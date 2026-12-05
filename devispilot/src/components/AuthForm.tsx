"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { useT } from "@/i18n/client";

export default function AuthForm({ mode }: { mode: "connexion" | "inscription" }) {
  const router = useRouter();
  const t = useT();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [loading, setLoading] = useState(false);
  const isSignup = mode === "inscription";

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setInfo("");
    if (isSignup && password.length < 8) {
      setError(t("auth.err_password_short"));
      return;
    }
    setLoading(true);
    try {
      const supabase = createClient();
      if (isSignup) {
        const { data, error } = await supabase.auth.signUp({ email, password });
        if (error) throw error;
        if (data.session) {
          router.push("/tableau-de-bord");
          router.refresh();
        } else {
          setInfo(t("auth.info_check_email"));
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        router.push("/tableau-de-bord");
        router.refresh();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      setError(
        msg.includes("Invalid login")
          ? t("auth.err_invalid")
          : msg || t("auth.err_generic")
      );
    } finally {
      setLoading(false);
    }
  }

  const field =
    "w-full rounded-lg border border-white/15 bg-white/5 px-4 py-3 text-white placeholder:text-gris/40";

  return (
    <main className="flex min-h-screen items-center justify-center px-6">
      <form onSubmit={onSubmit} className="w-full max-w-sm space-y-4">
        <Link href="/" className="text-lg font-bold tracking-tight">
          DevisPilot
        </Link>
        <h1 className="text-2xl font-bold">
          {isSignup ? t("common.sign_up") : t("common.sign_in")}
        </h1>

        <label className="block text-sm text-gris/70">
          {t("auth.email")}
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={`${field} mt-1`}
          />
        </label>
        <label className="block text-sm text-gris/70">
          {t("auth.password")}
          <input
            type="password"
            required
            autoComplete={isSignup ? "new-password" : "current-password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={`${field} mt-1`}
          />
        </label>

        {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
        {info && <p className="text-sm text-violet">{info}</p>}

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-lg bg-violet px-4 py-3 font-semibold hover:bg-violet/85 disabled:opacity-60"
        >
          {loading ? t("common.wait") : isSignup ? t("auth.submit_signup") : t("common.sign_in")}
        </button>

        <p className="text-sm text-gris/60">
          {isSignup ? t("auth.have_account") : t("auth.no_account")}{" "}
          <Link
            href={isSignup ? "/connexion" : "/inscription"}
            className="text-white underline"
          >
            {isSignup ? t("common.sign_in") : t("common.sign_up")}
          </Link>
        </p>
      </form>
    </main>
  );
}
