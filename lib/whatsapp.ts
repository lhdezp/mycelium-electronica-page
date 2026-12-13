import { formatPriceFromCup } from "@/lib/money";

export type WhatsAppLine = {
  name: string;
  quantity: number;
  unitPrice: number;
  discount?: number;
};

export function normalizeWhatsAppNumber(value: string) {
  return value.replace(/[^\d]/g, "");
}

export function buildWhatsAppMessage(input: {
  lines: WhatsAppLine[];
  subtotal: number;
  discount: number;
  total: number;
  currency?: string;
  cupPerUsd?: number;
  customerName?: string;
  notes?: string;
  businessName?: string;
}) {
  const currency = input.currency ?? "CUP";
  const cupPerUsd = input.cupPerUsd && input.cupPerUsd > 0 ? input.cupPerUsd : 1;
  const money = (amount: number) => formatPriceFromCup(amount, currency, cupPerUsd);
  const header = input.businessName
    ? `Hola ${input.businessName}, quiero confirmar este pedido:`
    : "Hola, quiero confirmar este pedido:";
  const rows = input.lines.slice(0, 30).map((line) => {
    const lineTotal = line.unitPrice * line.quantity;
    return `• ${line.quantity} x ${line.name} — ${money(lineTotal)}`;
  });

  if (input.lines.length > 30) {
    rows.push(`• y ${input.lines.length - 30} ítem(s) más.`);
  }

  const footer = [
    "",
    `Subtotal: ${money(input.subtotal)}`,
    input.discount > 0 ? `Descuento: -${money(input.discount)}` : null,
    `Total: ${money(input.total)}`,
    input.customerName ? `Nombre: ${input.customerName}` : null,
    input.notes ? `Notas: ${input.notes}` : null,
    "",
    "Enviado desde el catálogo web.",
  ].filter(Boolean);

  let message = [header, ...rows, ...footer].join("\n");

  if (message.length > 1800) {
    const compactRows = input.lines
      .slice(0, 12)
      .map((line) => `• ${line.quantity} x ${line.name}`);
    message = [
      header,
      ...compactRows,
      input.lines.length > 12 ? `• y ${input.lines.length - 12} ítem(s) más.` : "",
      "",
      `Total: ${money(input.total)}`,
      "El detalle completo está en la web.",
    ]
      .filter(Boolean)
      .join("\n");
  }

  return message;
}

export function whatsappUrl(number: string, message: string) {
  const normalized = normalizeWhatsAppNumber(number);
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}
