// Langues disponibles pour les devis. Pour en ajouter une : l'ajouter ici,
// dans src/lib/pdf/labels.ts (libellés du PDF) et, si l'écriture n'est pas latine,
// dans src/lib/pdf/fonts.ts (police).
export const LANGUAGES: [code: string, name: string][] = [
  ["fr", "Français"],
  ["en", "English"],
  ["es", "Español"],
  ["pt", "Português"],
  ["de", "Deutsch"],
  ["it", "Italiano"],
  ["ar", "العربية"],
  ["zh", "中文"],
  ["hi", "हिन्दी"],
];
