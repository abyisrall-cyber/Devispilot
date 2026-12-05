import path from "node:path";
import { Font } from "@react-pdf/renderer";

// Chaque écriture a sa police ; « Noto Sans » (latin) sert de secours pour les noms,
// e-mails, chiffres et codes mélangés au texte (ex. arabe + « DEV-2026-001 »).
const dir = path.join(process.cwd(), "src", "lib", "pdf", "fonts");
const f = (name: string) => path.join(dir, name);

let registered = false;
function register() {
  if (registered) return;
  registered = true;
  Font.register({
    family: "Noto Sans",
    fonts: [{ src: f("NotoSans-Regular.ttf") }, { src: f("NotoSans-Bold.ttf"), fontWeight: "bold" }],
  });
  Font.register({
    family: "Noto Sans Arabic",
    fonts: [{ src: f("NotoSansArabic-Regular.ttf") }, { src: f("NotoSansArabic-Bold.ttf"), fontWeight: "bold" }],
  });
  Font.register({
    family: "Noto Sans Devanagari",
    fonts: [{ src: f("NotoSansDevanagari-Regular.ttf") }, { src: f("NotoSansDevanagari-Bold.ttf"), fontWeight: "bold" }],
  });
  // Le chinois pèse ~8 Mo par graisse : un seul fichier, utilisé aussi pour le gras.
  Font.register({
    family: "Noto Sans SC",
    fonts: [{ src: f("NotoSansSC-Regular.otf") }, { src: f("NotoSansSC-Regular.otf"), fontWeight: "bold" }],
  });
  // Pas de césure automatique (mauvaise pour les noms propres et les écritures non latines).
  Font.registerHyphenationCallback((word) => [word]);
}

export function fontFamilyFor(lang: string): string[] {
  register();
  switch (lang) {
    case "ar": return ["Noto Sans Arabic", "Noto Sans"];
    case "hi": return ["Noto Sans Devanagari", "Noto Sans"];
    case "zh": return ["Noto Sans SC", "Noto Sans"];
    default: return ["Noto Sans"];
  }
}
