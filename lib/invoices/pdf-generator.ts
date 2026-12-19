import PDFDocument from 'pdfkit'
import { Readable } from 'stream'
import { InvoiceData, getInvoiceData } from './service'
import { Decimal } from '@prisma/client/runtime/library'

function formatCurrency(value: Decimal | number, currency: string = 'CUP'): string {
  const num = typeof value === 'number' ? value : value.toNumber()
  
  if (currency === 'USD') {
    return `$${num.toFixed(2)}`
  }
  return `₱${num.toFixed(2)}`
}

function formatDate(date: Date): string {
  return new Intl.DateTimeFormat('es-AR', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

export async function generateInvoicePDF(saleId: string): Promise<Buffer> {
  const invoiceData = await getInvoiceData(saleId)

  if (!invoiceData) {
    throw new Error('Venta no encontrada')
  }

  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({
        size: 'A4',
        margin: 50,
        bufferPages: true,
      })

      const chunks: Buffer[] = []
      doc.on('data', (chunk) => chunks.push(chunk))
      doc.on('end', () => resolve(Buffer.concat(chunks)))
      doc.on('error', reject)

      // Encabezado
      doc.fontSize(20).font('Helvetica-Bold').text(invoiceData.businessName, { align: 'center' })
      doc.fontSize(10).font('Helvetica').text(invoiceData.businessPhone || '', { align: 'center' })
      doc.fontSize(10).text(invoiceData.businessEmail || '', { align: 'center' })
      doc.moveDown(0.3)

      // Separador
      doc.moveTo(50, doc.y).lineTo(550, doc.y).stroke()
      doc.moveDown(0.3)

      // Título de factura
      doc.fontSize(14).font('Helvetica-Bold').text('FACTURA', { align: 'center' })
      doc.fontSize(10).font('Helvetica')

      // Info de factura
      const infoY = doc.y
      doc.text(`Número: ${invoiceData.invoiceNumber}`, 50)
      doc.text(`Fecha: ${formatDate(invoiceData.date)}`, 300)
      
      doc.moveDown(0.2)
      doc.text(`Código de venta: ${invoiceData.saleCode}`, 50)
      doc.moveDown(0.3)

      // Separador
      doc.moveTo(50, doc.y).lineTo(550, doc.y).stroke()
      doc.moveDown(0.3)

      // Datos de ubicación y cliente
      doc.fontSize(10).font('Helvetica-Bold').text('Sede:', 50)
      doc.fontSize(9).font('Helvetica')
      doc.text(invoiceData.locationName, 50)
      if (invoiceData.locationAddress) {
        doc.text(invoiceData.locationAddress, 50)
      }
      if (invoiceData.locationPhone) {
        doc.text(`Tel: ${invoiceData.locationPhone}`, 50)
      }

      doc.moveDown(0.3)
      doc.fontSize(10).font('Helvetica-Bold').text('Cliente:', 50)
      doc.fontSize(9).font('Helvetica')
      if (invoiceData.customerName) {
        doc.text(invoiceData.customerName, 50)
        if (invoiceData.customerPhone) {
          doc.text(`Tel: ${invoiceData.customerPhone}`, 50)
        }
      } else {
        doc.text('Cliente General', 50)
      }

      doc.moveDown(0.5)

      // Tabla de productos
      const tableTop = doc.y
      const col1 = 50
      const col2 = 250
      const col3 = 350
      const col4 = 450

      // Headers
      doc.fontSize(9).font('Helvetica-Bold')
      doc.text('Producto', col1, tableTop)
      doc.text('Cant.', col2, tableTop)
      doc.text('Precio unit.', col3, tableTop)
      doc.text('Total', col4, tableTop)

      doc.moveTo(50, tableTop + 15).lineTo(550, tableTop + 15).stroke()

      // Items
      doc.fontSize(8).font('Helvetica')
      let y = tableTop + 20

      for (const item of invoiceData.items) {
        doc.text(item.name.substring(0, 25), col1, y)
        doc.text(item.quantity.toString(), col2, y)
        doc.text(formatCurrency(item.unitPrice, invoiceData.currency), col3, y)
        doc.text(formatCurrency(item.total, invoiceData.currency), col4, y)
        y += 15

        if (y > 750) {
          doc.addPage()
          y = 50
        }
      }

      doc.moveTo(50, y).lineTo(550, y).stroke()
      y += 10

      // Totales
      doc.fontSize(9).font('Helvetica')
      doc.text(`Subtotal: ${formatCurrency(invoiceData.subtotal, invoiceData.currency)}`, col4, y, { align: 'right', width: 100 })
      y += 15

      if (invoiceData.discount.isPositive?.() || (typeof invoiceData.discount === 'number' && invoiceData.discount > 0)) {
        doc.text(`Descuento: -${formatCurrency(invoiceData.discount, invoiceData.currency)}`, col4, y, { align: 'right', width: 100 })
        y += 15
      }

      doc.fontSize(10).font('Helvetica-Bold')
      doc.text(`TOTAL: ${formatCurrency(invoiceData.total, invoiceData.currency)}`, col4, y, { align: 'right', width: 100 })
      y += 15

      // Método de pago
      doc.fontSize(9).font('Helvetica')
      doc.text(`Método de pago: ${invoiceData.paymentMethod}`, 50, y)
      
      y += 30
      doc.fontSize(8).text('Gracias por su compra', 50, y, { align: 'center', width: 500 })

      doc.end()
    } catch (error) {
      reject(error)
    }
  })
}
