import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getT } from "@/i18n/server";
import ProfileForm, { type Profile } from "@/components/ProfileForm";

// Page personnelle : rendue à chaque visite (dépend de la session).
export const instant = false;

export default async function ProfilPage() {
  const { t } = await getT();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/connexion");

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  let logoUrl: string | null = null;
  if (profile?.logo_path) {
    const { data } = await supabase.storage
      .from("logos")
      .createSignedUrl(profile.logo_path, 3600);
    logoUrl = data?.signedUrl ?? null;
  }

  return (
    <main className="mx-auto max-w-2xl px-6 py-10">
      <Link href="/tableau-de-bord" className="text-sm text-gris/60 hover:text-white">
        {t("common.back_dashboard")}
      </Link>
      <h1 className="mt-6 text-3xl font-bold">{t("profile.title")}</h1>
      <p className="mt-2 text-gris/70">
        {t("profile.subtitle")}
      </p>

      {error || !profile ? (
        <p role="alert" className="mt-8 rounded-2xl border border-red-400/40 bg-red-400/10 p-5 text-sm text-red-300">
          {t("profile.not_found")} {t("setup.run_before")}
          <code className="mx-1">001_profil.sql</code>
          {t("setup.run_after")}
        </p>
      ) : (
        <ProfileForm
          userId={user.id}
          profile={profile as Profile}
          initialLogoUrl={logoUrl}
        />
      )}
    </main>
  );
}
