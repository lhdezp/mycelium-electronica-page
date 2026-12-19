import { prisma } from '@/lib/prisma'
import { Decimal } from '@prisma/client/runtime/library'

interface InvoiceData {
  invoiceNumber: string
  saleCode: string
  date: Date
  locationName: string
  locationAddress?: string
  locationPhone?: string
  customerName?: string
  customerPhone?: string
  items: {
    name: string
    sku: string
    quantity: number
    unitPrice: Decimal
    total: Decimal
  }[]
  subtotal: Decimal
  discount: Decimal
  total: Decimal
  paymentMethod: string
  currency: string
  businessName: string
  businessEmail?: string
  businessPhone?: string
}

export async function generateInvoiceNumber(): Promise<string> {
  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')

  // Contar facturas del día
  const startOfDay = new Date(now)
  startOfDay.setHours(0, 0, 0, 0)
  const endOfDay = new Date(now)
  endOfDay.setHours(23, 59, 59, 999)

  const count = await prisma.invoice.count({
    where: {
      generatedAt: {
        gte: startOfDay,
        lte: endOfDay,
      },
    },
  })

  const sequence = String(count + 1).padStart(5, '0')
  return `INV-${year}${month}${day}-${sequence}`
}

export async function createInvoice(saleId: string): Promise<string> {
  // Verificar que no exista factura para esta venta
  const existing = await prisma.invoice.findUnique({
    where: { saleId },
  })

  if (existing) {
    return existing.invoiceNumber
  }

  const invoiceNumber = await generateInvoiceNumber()

  const invoice = await prisma.invoice.create({
    data: {
      saleId,
      invoiceNumber,
    },
  })

  return invoice.invoiceNumber
}

export async function getInvoiceData(saleId: string): Promise<InvoiceData | null> {
  const sale = await prisma.sale.findUnique({
    where: { id: saleId },
    include: {
      location: true,
      items: true,
    },
  })

  if (!sale) return null

  const invoice = await prisma.invoice.findUnique({
    where: { saleId },
  })

  const settings = await prisma.businessSettings.findUnique({
    where: { id: 'singleton' },
  })

  const invoiceNumber = invoice?.invoiceNumber || (await createInvoice(saleId))

  // Enriquecer items con nombres de categoría si es necesario
  const enrichedItems = await Promise.all(
    sale.items.map(async (item) => {
      let itemData = {
        name: item.name,
        sku: item.sku,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        total: item.lineTotal,
      }
      return itemData
    })
  )

  return {
    invoiceNumber,
    saleCode: sale.code,
    date: sale.createdAt,
    locationName: sale.location.name,
    locationAddress: sale.location.address || undefined,
    locationPhone: sale.location.phone || undefined,
    customerName: sale.customerName || undefined,
    customerPhone: sale.customerPhone || undefined,
    items: enrichedItems,
    subtotal: sale.subtotal,
    discount: sale.discount,
    total: sale.total,
    paymentMethod: sale.paymentMethod,
    currency: sale.currency,
    businessName: settings?.businessName || 'Mycelium Electrónica',
    businessEmail: settings?.email || undefined,
    businessPhone: settings?.phone || undefined,
  }
}
