import { Workbook } from 'exceljs'
import { getSalesReport, SalesReportItem } from '@/lib/reports/queries'

interface ExcelReportOptions {
  startDate: Date
  endDate: Date
  locationId?: string
  userId?: string
  paymentMethod?: string
}

export async function generateSalesReportExcel(options: ExcelReportOptions): Promise<Buffer> {
  const report = await getSalesReport(options)

  const workbook = new Workbook()
  const worksheet = workbook.addWorksheet('Reporte de Ventas')

  // Encabezado
  const dateRange = `${options.startDate.toLocaleDateString('es-AR')} - ${options.endDate.toLocaleDateString('es-AR')}`
  worksheet.mergeCells('A1:F1')
  worksheet.getCell('A1').value = `Reporte de Ventas: ${dateRange}`
  worksheet.getCell('A1').font = { bold: true, size: 14 }
  worksheet.getCell('A1').alignment = { horizontal: 'center' }

  // Headers de tabla
  worksheet.addRow([])
  const headerRow = worksheet.addRow([
    'Producto',
    'SKU',
    'Categoría',
    'Cantidad vendida',
    'Dinero que entró',
    'Dinero que costó',
    'Ganancia',
    '% de ganancia',
  ])

  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } }
  headerRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0387D1' } }
  headerRow.alignment = { horizontal: 'center', vertical: 'middle' }

  // Datos
  for (const item of report) {
    worksheet.addRow([
      item.itemName,
      item.itemSku,
      item.categoryName || '-',
      item.quantitySold,
      item.totalRevenue.toNumber(),
      item.totalCost.toNumber(),
      item.totalProfit.toNumber(),
      `${item.profitMargin.toFixed(2)}%`,
    ])
  }

  // Formato de columnas
  worksheet.columns = [
    { width: 25 },
    { width: 12 },
    { width: 15 },
    { width: 18 },
    { width: 18 },
    { width: 18 },
    { width: 15 },
    { width: 15 },
  ]

  // Formato de números
  for (let i = 2; i <= report.length + 3; i++) {
    for (let j = 5; j <= 7; j++) {
      const cell = worksheet.getCell(i, j)
      if (cell && typeof cell.value === 'number') {
        cell.numFmt = '#,##0.00'
      }
    }
  }

  // Total al final
  if (report.length > 0) {
    const totalRow = worksheet.addRow([])
    totalRow.getCell(1).value = 'TOTAL'
    totalRow.getCell(1).font = { bold: true }

    const totalRevenue = report.reduce((sum, item) => sum + item.totalRevenue.toNumber(), 0)
    const totalCost = report.reduce((sum, item) => sum + item.totalCost.toNumber(), 0)
    const totalProfit = report.reduce((sum, item) => sum + item.totalProfit.toNumber(), 0)
    const totalQty = report.reduce((sum, item) => sum + item.quantitySold, 0)
    const totalMargin = totalRevenue > 0 ? ((totalProfit / totalRevenue) * 100).toFixed(2) : '0.00'

    totalRow.getCell(4).value = totalQty
    totalRow.getCell(5).value = totalRevenue
    totalRow.getCell(6).value = totalCost
    totalRow.getCell(7).value = totalProfit
    totalRow.getCell(8).value = `${totalMargin}%`

    // Formato de fila total
    for (let j = 1; j <= 8; j++) {
      const cell = totalRow.getCell(j)
      cell.font = { bold: true }
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE8F5E9' } }
      if (j >= 5 && j <= 7) {
        cell.numFmt = '#,##0.00'
      }
    }
  }

  const buffer = await workbook.xlsx.writeBuffer()
  return Buffer.from(buffer)
}
