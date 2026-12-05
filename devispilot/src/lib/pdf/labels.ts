export type Labels = {
  quote: string; number: string; issued: string; validUntil: string; billedTo: string; subject: string;
  description: string; qty: string; unitPrice: string; amount: string;
  subtotal: string; discount: string; total: string; notes: string;
  page: (n: number, total: number) => string;
};

const L: Record<string, Labels> = {
  fr: { quote: "DEVIS", number: "N°", issued: "Date d'émission", validUntil: "Valable jusqu'au", billedTo: "Destinataire", subject: "Objet", description: "Description", qty: "Qté", unitPrice: "Prix unitaire", amount: "Montant", subtotal: "Sous-total", discount: "Remise", total: "Total", notes: "Notes et conditions", page: (n, t) => `Page ${n} / ${t}` },
  en: { quote: "QUOTE", number: "No.", issued: "Issue date", validUntil: "Valid until", billedTo: "Bill to", subject: "Subject", description: "Description", qty: "Qty", unitPrice: "Unit price", amount: "Amount", subtotal: "Subtotal", discount: "Discount", total: "Total", notes: "Notes and terms", page: (n, t) => `Page ${n} / ${t}` },
  es: { quote: "PRESUPUESTO", number: "N.º", issued: "Fecha de emisión", validUntil: "Válido hasta", billedTo: "Cliente", subject: "Asunto", description: "Descripción", qty: "Cant.", unitPrice: "Precio unitario", amount: "Importe", subtotal: "Subtotal", discount: "Descuento", total: "Total", notes: "Notas y condiciones", page: (n, t) => `Página ${n} / ${t}` },
  pt: { quote: "ORÇAMENTO", number: "N.º", issued: "Data de emissão", validUntil: "Válido até", billedTo: "Cliente", subject: "Assunto", description: "Descrição", qty: "Qtd.", unitPrice: "Preço unitário", amount: "Valor", subtotal: "Subtotal", discount: "Desconto", total: "Total", notes: "Notas e condições", page: (n, t) => `Página ${n} / ${t}` },
  de: { quote: "ANGEBOT", number: "Nr.", issued: "Ausstellungsdatum", validUntil: "Gültig bis", billedTo: "Kunde", subject: "Betreff", description: "Beschreibung", qty: "Menge", unitPrice: "Einzelpreis", amount: "Betrag", subtotal: "Zwischensumme", discount: "Rabatt", total: "Gesamt", notes: "Hinweise und Bedingungen", page: (n, t) => `Seite ${n} / ${t}` },
  it: { quote: "PREVENTIVO", number: "N.", issued: "Data di emissione", validUntil: "Valido fino al", billedTo: "Cliente", subject: "Oggetto", description: "Descrizione", qty: "Qtà", unitPrice: "Prezzo unitario", amount: "Importo", subtotal: "Subtotale", discount: "Sconto", total: "Totale", notes: "Note e condizioni", page: (n, t) => `Pagina ${n} / ${t}` },
  ar: { quote: "عرض سعر", number: "رقم", issued: "تاريخ الإصدار", validUntil: "صالح حتى", billedTo: "العميل", subject: "الموضوع", description: "الوصف", qty: "الكمية", unitPrice: "سعر الوحدة", amount: "المبلغ", subtotal: "المجموع الفرعي", discount: "الخصم", total: "الإجمالي", notes: "ملاحظات وشروط", page: (n, t) => `صفحة ${n} / ${t}` },
  zh: { quote: "报价单", number: "编号", issued: "开具日期", validUntil: "有效期至", billedTo: "客户", subject: "主题", description: "说明", qty: "数量", unitPrice: "单价", amount: "金额", subtotal: "小计", discount: "折扣", total: "总计", notes: "备注与条款", page: (n, t) => `第 ${n} / ${t} 页` },
  hi: { quote: "कोटेशन", number: "क्र.", issued: "जारी करने की तिथि", validUntil: "इस तिथि तक मान्य", billedTo: "ग्राहक", subject: "विषय", description: "विवरण", qty: "मात्रा", unitPrice: "इकाई मूल्य", amount: "राशि", subtotal: "उप-योग", discount: "छूट", total: "कुल", notes: "नोट्स और शर्तें", page: (n, t) => `पृष्ठ ${n} / ${t}` },
};

// Chiffres latins partout (0-9) : lisibles et sans caractères de direction invisibles.
const LOCALES: Record<string, string> = {
  fr: "fr-FR", en: "en-GB", es: "es-ES", pt: "pt-PT", de: "de-DE", it: "it-IT",
  ar: "ar-u-nu-latn", zh: "zh-CN", hi: "hi-IN",
};

export const labelsFor = (lang: string): Labels => L[lang] ?? L.en;
export const localeFor = (lang: string): string => LOCALES[lang] ?? "en-GB";
export const isRtl = (lang: string): boolean => lang === "ar";
