import { formatMoney } from "@/lib/money";

export type WhatsAppLine = {
  name: string;
  quantity: number;
  unitPriceCents: number;
  discountCents?: number;
};

export function normalizeWhatsAppNumber(value: string) {
  return value.replace(/[^\d]/g, "");
}

export function buildWhatsAppMessage(input: {
  lines: WhatsAppLine[];
  subtotalCents: number;
  discountCents: number;
  totalCents: number;
  currency?: string;
  customerName?: string;
  notes?: string;
  businessName?: string;
}) {
  const currency = input.currency ?? "ARS";
  const header = `Hola ${input.businessName ?? "Mycelium Electrónica"}, quiero confirmar este pedido:`;
  const rows = input.lines.slice(0, 30).map((line) => {
    const lineTotal = line.unitPriceCents * line.quantity;
    return `• ${line.quantity} x ${line.name} — ${formatMoney(lineTotal, currency)}`;
  });

  if (input.lines.length > 30) {
    rows.push(`• y ${input.lines.length - 30} ítem(s) más.`);
  }

  const footer = [
    "",
    `Subtotal: ${formatMoney(input.subtotalCents, currency)}`,
    input.discountCents > 0 ? `Descuento: -${formatMoney(input.discountCents, currency)}` : null,
    `Total: ${formatMoney(input.totalCents, currency)}`,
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
      `Total: ${formatMoney(input.totalCents, currency)}`,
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
