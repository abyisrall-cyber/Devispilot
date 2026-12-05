# DevisPilot

Transforme une demande client (texte, message, note vocale) en devis PDF professionnel.
Next.js · React · TypeScript · Tailwind · Supabase · React PDF · IA interchangeable.

## Lancer en local (Windows)

```powershell
npm install
Copy-Item .env.example .env.local   # puis remplir .env.local
npm run dev                          # http://localhost:3000
```

## Variables d'environnement

| Variable | Rôle | Visible du navigateur ? |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Adresse du projet Supabase | oui (normal) |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Clé « publishable » Supabase (ancien nom accepté : `NEXT_PUBLIC_SUPABASE_ANON_KEY`) | oui (normal) |
| `AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL` | Fournisseur d'IA compatible OpenAI | **non, secret** |
| `STT_MODEL` | Modèle de transcription audio | non |
| `PRO_PRICE_LABEL`, `BILLING_CONTACT` | Textes de la page Abonnement quand aucun prix n'est défini (facultatif) | non |
| `FLW_SECRET_KEY` | Clé secrète Flutterwave (test d'abord) | **non, secret** |
| `FLW_SECRET_HASH` | Code secret des webhooks Flutterwave (vous le choisissez) | **non, secret** |
| `SUPABASE_SECRET_KEY` | Clé « secret » Supabase (ancien nom accepté : `SUPABASE_SERVICE_ROLE_KEY`), utilisée seulement pour confirmer un paiement vérifié | **non, très secrète** |
| `SITE_URL` | Adresse publique du site, sans « / » final | non |

Ne jamais utiliser la clé `service_role` de Supabase dans ce projet.

## Base de données

Sur un projet Supabase neuf : exécuter `supabase/tout-en-un.sql` (scripts 001 à 008) (SQL Editor › Run).
Sur un projet existant : exécuter seulement les scripts `00x` manquants, dans l'ordre.

## Abonnements (période prépayée)

Deux plans : `free` et `pro`. Les limites (nombre de devis, appels IA) se modifient dans
Supabase › Table Editor › `plan_limits`, sans toucher au code.

Pour activer ou renouveler un abonnement après un paiement reçu, dans Supabase › SQL Editor :

```sql
select public.apply_payment(
  (select id from auth.users where email = 'client@example.com'),
  'pro', 1,                  -- plan, nombre de mois payés
  'wave', 'REF-UNIQUE-001',  -- moyen de paiement, référence UNIQUE du paiement
  15000, 'XOF'               -- montant et devise (pour l'historique)
);
```

La même référence n'est jamais comptée deux fois, et les mois s'additionnent si le client renouvelle
avant l'échéance. Un utilisateur ne peut pas appeler cette fonction lui-même. Plus tard, un service
de paiement pourra l'appeler automatiquement depuis un webhook (clé `service_role`, côté serveur seulement).

## Paiement en ligne (carte + mobile money, via Flutterwave)

Le client choisit une durée sur la page Abonnement et paie sur la page sécurisée de Flutterwave
(carte bancaire, ou mobile money Orange / MTN / Moov / Wave en francs CFA). Nous ne voyons jamais
ses informations de paiement. Une fois le paiement **vérifié auprès de Flutterwave** (montant, devise
et référence), l'abonnement est prolongé ; confirmer deux fois ne prolonge qu'une fois.

1. Créez un compte Flutterwave (activité en Côte d'Ivoire) et restez en **mode test** au début.
2. Flutterwave › Settings › API : copiez la clé secrète → `FLW_SECRET_KEY`.
3. Flutterwave › Settings › Webhooks : adresse `https://votre-domaine/api/billing/webhook` et un
   **Secret hash** de votre choix (une longue chaîne aléatoire) → le même dans `FLW_SECRET_HASH`.
4. Supabase › Settings › API Keys : copiez la clé « secret » → `SUPABASE_SECRET_KEY`
   (dans Vercel uniquement, jamais avec `NEXT_PUBLIC_`, jamais dans le code ni sur GitHub).
5. `SITE_URL` = l'adresse publique de votre site.
6. Exécutez `supabase/008_paiements.sql`, puis **fixez vos prix** (aucun prix n'est fourni, c'est à vous de choisir) :

```sql
insert into public.plan_prices (months, currency, amount) values
  (1,  'XOF', VOTRE_PRIX_1_MOIS),
  (3,  'XOF', VOTRE_PRIX_3_MOIS),
  (12, 'XOF', VOTRE_PRIX_12_MOIS);
-- Autre devise pour les clients étrangers (carte seulement) : ajoutez des lignes 'EUR' ou 'USD',
-- après avoir vérifié que votre compte Flutterwave accepte cette devise.
-- Pour retirer une formule : update public.plan_prices set active = false where months = 12;
```

7. Testez avec les moyens de paiement de test de Flutterwave (voir leur documentation « testing »).
   En local, le retour après paiement active l'abonnement sans webhook ; le webhook, lui,
   demande une adresse publique (testez sur Vercel).
8. Passage en réel : clés « live » dans Vercel, vérification de votre entreprise chez Flutterwave,
   moyens de paiement carte et mobile money activés dans votre tableau de bord.
Si le montant reçu ne correspond pas à la formule, l'abonnement n'est pas activé et une ligne
« [billing] montant/devise inattendus » apparaît dans les journaux Vercel : vérifiez alors à la main.
Tant qu'aucun prix n'est défini, la page Abonnement affiche `BILLING_CONTACT` et l'activation
manuelle (`apply_payment`) reste possible.

## Mise en ligne (GitHub + Vercel)

1. Pousser le code sur GitHub (le fichier `.env.local` n'est jamais envoyé).
2. Vercel › Add New › Project › importer le dépôt › saisir les variables ci-dessus › Deploy.
3. Supabase › Authentication › URL Configuration : mettre l'adresse Vercel dans **Site URL**
   et dans **Redirect URLs**.
4. Supabase › Authentication › Providers › Email : réactiver **Confirm email**
   et configurer un **SMTP personnalisé** (l'e-mail par défaut de Supabase est très limité).

## Import de messages

Dans « Nouveau devis », « Importer un fichier » accepte un `.txt` ou un export de conversation
WhatsApp (`.txt` Android, `.zip` iPhone). Le fichier est lu dans le navigateur ; pour une conversation
à plusieurs personnes, l'utilisateur coche le client, et seul le texte inséré part vers l'IA.
La logique est dans `src/lib/import/chat.ts`.

## Langue de l'interface (français / anglais)

La langue vient du choix de l'utilisateur (sélecteur en haut de page, mémorisé dans un cookie),
sinon de la langue de son navigateur, sinon du français. Les textes sont dans `src/i18n/fr.ts`
et `src/i18n/en.ts` (mêmes clés dans les deux fichiers : TypeScript signale toute clé manquante).

Pour ajouter une langue d'interface : copier `en.ts` en `xx.ts` et le traduire, puis l'ajouter
dans `src/i18n/index.ts` (listes `LOCALES`, `LOCALE_NAMES` et `dictionaries`). Une langue écrite
de droite à gauche (arabe) demandera en plus d'adapter la mise en page.
La langue de l'interface est indépendante de la langue des devis PDF (9 langues, voir ci-dessous).

## Ajouter une langue de devis

`src/lib/languages.ts` (liste) → `src/lib/pdf/labels.ts` (libellés) → `src/lib/pdf/fonts.ts`
(police, seulement si l'écriture n'est pas latine). Polices Noto : licence SIL OFL.
