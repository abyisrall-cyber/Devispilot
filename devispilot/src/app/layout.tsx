import type { Metadata } from "next";
import { Suspense } from "react";
import "./globals.css";
import { I18nProvider } from "@/i18n/client";
import { getLocale } from "@/i18n/server";
import LanguageSwitcher from "@/components/LanguageSwitcher";

export const metadata: Metadata = {
  title: "DevisPilot",
  description:
    "Turn customer requests into professional PDF quotes. Transformez vos demandes clients en devis PDF professionnels.",
};

// La langue vient d'un cookie (ou du navigateur) : cette partie est donc rendue à chaque visite.
async function LocaleShell({ children }: { children: React.ReactNode }) {
  const locale = await getLocale();
  return (
    <I18nProvider locale={locale}>
      <LanguageSwitcher />
      {children}
    </I18nProvider>
  );
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr" className="h-full antialiased">
      <body className="min-h-full flex flex-col">
        <Suspense fallback={null}>
          <LocaleShell>{children}</LocaleShell>
        </Suspense>
      </body>
    </html>
  );
}
