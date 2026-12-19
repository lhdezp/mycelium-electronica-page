import { getInvoiceData } from './service'
import type { InvoiceData } from './service'
import type { Decimal } from '@prisma/client/runtime/library'

// ---------------------------------------------------------------------------
// Minimal PDF writer
//
// We build the PDF by hand instead of pulling in pdfkit: its fontkit dependency
// is incompatible with the @swc/helpers version used by Turbopack, which breaks
// the production build. This writer only uses the base-14 Helvetica fonts, so it
// needs no embedded font files and no external dependencies.
// ---------------------------------------------------------------------------

const PAGE_WIDTH = 595.28
const PAGE_HEIGHT = 841.89
const MARGIN = 50
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2
const LINE_HEIGHT = 14
const BOTTOM_LIMIT = 70

const PAYMENT_LABELS: Record<string, string> = {
  CASH: 'Efectivo',
  TRANSFER: 'Transferencia',
  CARD: 'Tarjeta',
  OTHER: 'Otro',
}

function sanitize(value: string): string {
  // WinAnsiEncoding is latin1-compatible; replace anything outside that range.
  return value.normalize('NFC').replace(/[^\x00-\xFF]/g, '?')
}

function escapePdfText(value: string): string {
  return sanitize(value)
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
    .replace(/[\r\n]/g, ' ')
}

function text(
  x: number,
  y: number,
  size: number,
  bold: boolean,
  value: string,
): string {
  const font = bold ? 'F2' : 'F1'
  return `BT /${font} ${size} Tf ${x.toFixed(2)} ${y.toFixed(2)} Td (${escapePdfText(value)}) Tj ET`
}

function textWidth(value: string, size: number, bold: boolean): number {
  // Rough Helvetica advance width: ~0.5em per glyph (0.55em for bold).
  return sanitize(value).length * size * (bold ? 0.55 : 0.5)
}

function textRight(
  right: number,
  y: number,
  size: number,
  bold: boolean,
  value: string,
): string {
  const x = Math.max(MARGIN, right - textWidth(value, size, bold))
  return text(x, y, size, bold, value)
}

function textCenter(y: number, size: number, bold: boolean, value: string): string {
  const x = Math.max(MARGIN, (PAGE_WIDTH - textWidth(value, size, bold)) / 2)
  return text(x, y, size, bold, value)
}

function horizontalRule(y: number, width = 0.7): string {
  return `${width} w ${MARGIN} ${y.toFixed(2)} m ${(PAGE_WIDTH - MARGIN).toFixed(2)} ${y.toFixed(2)} l S`
}

function truncate(value: string, max: number): string {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value
}

function formatMoney(value: Decimal | number, currency: string): string {
  const amount = typeof value === 'number' ? value : value.toNumber()
  const formatted = new Intl.NumberFormat('es-AR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount)
  return currency === 'USD' ? `US$ ${formatted}` : `$ ${formatted}`
}

function formatDate(date: Date): string {
  const day = String(date.getDate()).padStart(2, '0')
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const year = date.getFullYear()
  const hours = String(date.getHours()).padStart(2, '0')
  const minutes = String(date.getMinutes()).padStart(2, '0')
  return `${day}/${month}/${year} ${hours}:${minutes}`
}

function buildPdf(pages: string[][]): Buffer {
  const pageEntries = pages.map((content, index) => ({
    pageId: 5 + index * 2,
    contentId: 6 + index * 2,
    content: content.join('\n'),
  }))

  const objects: string[] = []
  objects[1] = '<< /Type /Catalog /Pages 2 0 R >>'
  objects[2] = `<< /Type /Pages /Kids [${pageEntries
    .map((entry) => `${entry.pageId} 0 R`)
    .join(' ')}] /Count ${pageEntries.length} >>`
  objects[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'
  objects[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'

  for (const entry of pageEntries) {
    objects[entry.pageId] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] ` +
      `/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${entry.contentId} 0 R >>`
    objects[entry.contentId] =
      `<< /Length ${Buffer.byteLength(entry.content, 'latin1')} >>\nstream\n${entry.content}\nendstream`
  }

  let output = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n'
  const offsets: number[] = []
  for (let id = 1; id < objects.length; id++) {
    offsets[id] = Buffer.byteLength(output, 'latin1')
    output += `${id} 0 obj\n${objects[id]}\nendobj\n`
  }

  const xrefOffset = Buffer.byteLength(output, 'latin1')
  const size = objects.length
  output += `xref\n0 ${size}\n0000000000 65535 f \n`
  for (let id = 1; id < size; id++) {
    output += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`
  }
  output += `trailer\n<< /Size ${size} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`

  return Buffer.from(output, 'latin1')
}

function renderInvoice(invoice: InvoiceData): string[][] {
  const pages: string[][] = []
  let current: string[] = []
  let y = PAGE_HEIGHT - MARGIN

  const startPage = () => {
    current = []
    pages.push(current)
    y = PAGE_HEIGHT - MARGIN
  }

  const ensureSpace = (needed: number) => {
    if (y - needed < BOTTOM_LIMIT) {
      startPage()
    }
  }

  // Header
  startPage()
  current.push(textCenter(y, 17, true, invoice.businessName))
  y -= 18
  if (invoice.businessPhone) {
    current.push(textCenter(y, 9, false, `Tel: ${invoice.businessPhone}`))
    y -= 12
  }
  if (invoice.businessEmail) {
    current.push(textCenter(y, 9, false, invoice.businessEmail))
    y -= 12
  }
  y -= 4
  current.push(horizontalRule(y))
  y -= 22

  // Invoice title and identifiers
  current.push(textCenter(y, 14, true, 'FACTURA'))
  y -= 20
  current.push(text(MARGIN, y, 10, false, `Número: ${invoice.invoiceNumber}`))
  current.push(textRight(PAGE_WIDTH - MARGIN, y, 10, false, `Fecha: ${formatDate(invoice.date)}`))
  y -= 14
  current.push(text(MARGIN, y, 10, false, `Código de venta: ${invoice.saleCode}`))
  y -= 12
  current.push(horizontalRule(y))
  y -= 20

  // Location and customer
  current.push(text(MARGIN, y, 10, true, 'Sede'))
  y -= 13
  current.push(text(MARGIN, y, 9, false, invoice.locationName))
  y -= 12
  if (invoice.locationAddress) {
    current.push(text(MARGIN, y, 9, false, invoice.locationAddress))
    y -= 12
  }
  if (invoice.locationPhone) {
    current.push(text(MARGIN, y, 9, false, `Tel: ${invoice.locationPhone}`))
    y -= 12
  }
  y -= 4
  current.push(text(MARGIN, y, 10, true, 'Cliente'))
  y -= 13
  current.push(text(MARGIN, y, 9, false, invoice.customerName || 'Cliente general'))
  y -= 12
  if (invoice.customerName && invoice.customerPhone) {
    current.push(text(MARGIN, y, 9, false, `Tel: ${invoice.customerPhone}`))
    y -= 12
  }
  y -= 10

  // Items table header
  const colProduct = MARGIN
  const colQty = MARGIN + CONTENT_WIDTH * 0.58
  const colPrice = MARGIN + CONTENT_WIDTH * 0.72
  const colTotal = PAGE_WIDTH - MARGIN

  current.push(text(colProduct, y, 9, true, 'Producto'))
  current.push(textRight(colQty, y, 9, true, 'Cant.'))
  current.push(textRight(colPrice, y, 9, true, 'Precio'))
  current.push(textRight(colTotal, y, 9, true, 'Total'))
  y -= 6
  current.push(horizontalRule(y, 0.5))
  y -= 14

  // Items
  for (const item of invoice.items) {
    ensureSpace(LINE_HEIGHT + 10)
    current.push(text(colProduct, y, 9, false, truncate(item.name, 38)))
    current.push(textRight(colQty, y, 9, false, String(item.quantity)))
    current.push(textRight(colPrice, y, 9, false, formatMoney(item.unitPrice, invoice.currency)))
    current.push(textRight(colTotal, y, 9, false, formatMoney(item.total, invoice.currency)))
    y -= LINE_HEIGHT
  }

  y -= 2
  current.push(horizontalRule(y, 0.5))
  y -= 16

  // Totals
  ensureSpace(70)
  current.push(textRight(colTotal, y, 9, false, `Subtotal: ${formatMoney(invoice.subtotal, invoice.currency)}`))
  y -= 14
  if (invoice.discount.greaterThan(0)) {
    current.push(textRight(colTotal, y, 9, false, `Descuento: -${formatMoney(invoice.discount, invoice.currency)}`))
    y -= 14
  }
  current.push(textRight(colTotal, y, 11, true, `TOTAL: ${formatMoney(invoice.total, invoice.currency)}`))
  y -= 20

  // Payment method and footer
  current.push(
    text(MARGIN, y, 9, false, `Método de pago: ${PAYMENT_LABELS[invoice.paymentMethod] ?? invoice.paymentMethod}`),
  )
  y -= 24
  current.push(textCenter(y, 8, false, 'Gracias por su compra'))

  return pages
}

export async function generateInvoicePDF(saleId: string): Promise<Buffer> {
  const invoiceData = await getInvoiceData(saleId)

  if (!invoiceData) {
    throw new Error('Venta no encontrada')
  }

  return buildPdf(renderInvoice(invoiceData))
}
