import Link from "next/link";
import { getT } from "@/i18n/server";

export default async function Home() {
  const { t } = await getT();
  const lignes = [
    { nom: t("landing.line_logo"), qte: "1" },
    { nom: t("landing.line_flyers"), qte: "200" },
    { nom: t("landing.line_posters"), qte: "10" },
  ];

  return (
    <div className="flex min-h-screen flex-col">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-5">
        <span className="text-lg font-bold tracking-tight">DevisPilot</span>
        <nav className="flex items-center gap-3 text-sm">
          <Link href="/connexion" className="px-3 py-2 text-gris/80 hover:text-white">
            {t("common.sign_in")}
          </Link>
          <Link href="/inscription" className="rounded-lg bg-violet px-4 py-2 font-semibold hover:bg-violet/85">
            {t("common.sign_up")}
          </Link>
        </nav>
      </header>

      <main className="mx-auto grid w-full max-w-6xl flex-1 items-center gap-12 px-6 py-12 lg:grid-cols-2 lg:py-20">
        <section>
          <h1 className="text-4xl font-bold leading-tight tracking-tight sm:text-5xl">{t("landing.title")}</h1>
          <p className="mt-5 max-w-lg text-lg text-gris/70">{t("landing.subtitle")}</p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link href="/inscription" className="rounded-lg bg-violet px-6 py-3 text-center font-semibold hover:bg-violet/85">
              {t("landing.cta_primary")}
            </Link>
            <a href="#exemple" className="rounded-lg border border-white/20 px-6 py-3 text-center font-semibold text-gris hover:bg-white/5">
              {t("landing.cta_secondary")}
            </a>
          </div>
          <p className="mt-4 text-sm text-gris/50">{t("landing.no_invented_prices")}</p>
        </section>

        <section id="exemple" aria-label={t("landing.example_label")} className="grid gap-4">
          <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-5">
            <p className="text-sm text-gris/50">{t("landing.message_from")}</p>
            <p className="mt-2 text-gris">{t("landing.message_body")}</p>
          </div>

          <div className="rounded-2xl bg-white p-5 text-noir shadow-2xl shadow-violet/20">
            <div className="flex items-center justify-between">
              <p className="font-bold">{t("landing.quote_title")}</p>
              <span className="rounded-full bg-violet/10 px-3 py-1 text-xs font-semibold text-violet">
                {t("landing.draft_badge")}
              </span>
            </div>
            <table className="mt-4 w-full text-left text-sm">
              <thead className="text-noir/50">
                <tr className="border-b border-noir/10">
                  <th className="py-2 font-medium">{t("landing.col_service")}</th>
                  <th className="py-2 font-medium">{t("landing.col_qty")}</th>
                  <th className="py-2 text-right font-medium">{t("landing.col_price")}</th>
                </tr>
              </thead>
              <tbody>
                {lignes.map((l) => (
                  <tr key={l.nom} className="border-b border-noir/5">
                    <td className="py-2">{l.nom}</td>
                    <td className="py-2">{l.qte}</td>
                    <td className="py-2 text-right text-violet">{t("landing.price_tbd")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-4 text-xs text-noir/50">{t("landing.missing")}</p>
          </div>
        </section>
      </main>

      <footer className="px-6 py-6 text-center text-sm text-gris/40">© 2026 DevisPilot</footer>
    </div>
  );
}
