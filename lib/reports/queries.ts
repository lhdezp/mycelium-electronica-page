import { prisma } from '@/lib/prisma'
import { Decimal } from '@prisma/client/runtime/library'
import { startOfDay, endOfDay } from 'date-fns'

export interface SalesReportFilters {
  startDate: Date
  endDate: Date
  locationId?: string
  userId?: string
  paymentMethod?: string
}

export interface SalesReportItem {
  itemId: string
  itemName: string
  itemSku: string
  categoryName?: string
  quantitySold: number
  totalRevenue: Decimal
  totalCost: Decimal
  totalProfit: Decimal
  profitMargin: number
}

export async function getSalesReport(filters: SalesReportFilters): Promise<SalesReportItem[]> {
  const startDate = startOfDay(filters.startDate)
  const endDate = endOfDay(filters.endDate)

  const saleItems = await prisma.saleItem.findMany({
    where: {
      sale: {
        createdAt: {
          gte: startDate,
          lte: endDate,
        },
        locationId: filters.locationId,
        userId: filters.userId,
        paymentMethod: filters.paymentMethod as any,
        status: 'COMPLETED',
      },
    },
    include: {
      item: {
        include: {
          category: true,
        },
      },
    },
  })

  // Agrupar por producto
  const grouped = new Map<string, (typeof saleItems)[0][]>()
  
  for (const saleItem of saleItems) {
    if (!saleItem.itemId) continue
    
    const key = saleItem.itemId
    if (!grouped.has(key)) {
      grouped.set(key, [])
    }
    grouped.get(key)!.push(saleItem)
  }

  // Calcular datos agregados
  const report: SalesReportItem[] = []

  for (const [itemId, items] of grouped.entries()) {
    if (!items[0].item) continue

    const totalQty = items.reduce((sum, si) => sum + si.quantity, 0)
    const totalRevenue = items.reduce((sum, si) => sum.plus(si.lineTotal), new Decimal(0))
    const totalCost = new Decimal(items[0].item.cost || 0).times(totalQty)
    const totalProfit = totalRevenue.minus(totalCost)
    const profitMargin = totalRevenue.isZero() 
      ? 0 
      : totalProfit.dividedBy(totalRevenue).times(100).toNumber()

    report.push({
      itemId,
      itemName: items[0].item.name,
      itemSku: items[0].item.sku,
      categoryName: items[0].item.category?.name,
      quantitySold: totalQty,
      totalRevenue,
      totalCost,
      totalProfit,
      profitMargin,
    })
  }

  return report.sort((a, b) => b.totalRevenue.cmp(a.totalRevenue))
}

export interface LocationSalesKpis {
  salesToday: Decimal
  salesThisMonth: Decimal
  averageTicket: Decimal
  profitThisMonth: Decimal
  profitMarginThisMonth: number
}

export async function getLocationKpis(locationId: string): Promise<LocationSalesKpis> {
  const now = new Date()
  const todayStart = startOfDay(now)
  const todayEnd = endOfDay(now)
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)
  const monthEnd = endOfDay(now)

  // Ventas de hoy
  const todaySales = await prisma.sale.aggregate({
    where: {
      locationId,
      createdAt: { gte: todayStart, lte: todayEnd },
      status: 'COMPLETED',
    },
    _sum: { total: true },
    _count: true,
  })

  // Ventas del mes
  const monthSales = await prisma.sale.aggregate({
    where: {
      locationId,
      createdAt: { gte: monthStart, lte: monthEnd },
      status: 'COMPLETED',
    },
    _sum: { total: true },
    _count: true,
  })

  // Rentabilidad del mes
  const monthReport = await getSalesReport({
    startDate: monthStart,
    endDate: monthEnd,
    locationId,
  })

  const totalProfit = monthReport.reduce((sum, item) => sum.plus(item.totalProfit), new Decimal(0))
  const totalRevenue = monthReport.reduce((sum, item) => sum.plus(item.totalRevenue), new Decimal(0))
  const profitMargin = totalRevenue.isZero() 
    ? 0 
    : totalProfit.dividedBy(totalRevenue).times(100).toNumber()

  return {
    salesToday: new Decimal(todaySales._sum.total || 0),
    salesThisMonth: new Decimal(monthSales._sum.total || 0),
    averageTicket: monthSales._count > 0 
      ? new Decimal(monthSales._sum.total || 0).dividedBy(monthSales._count)
      : new Decimal(0),
    profitThisMonth: totalProfit,
    profitMarginThisMonth: profitMargin,
  }
}

export interface InventoryAnalysisItem {
  itemId: string
  itemName: string
  itemSku: string
  categoryName?: string
  currentStock: number
  minStock: number
  costPerUnit: Decimal
  salePrice: Decimal
  gainPerUnit: Decimal
  warehouseValue: Decimal
  saleValue: Decimal
  monthlySalesQty: number
  daysUntilOutOfStock: number
  estimatedOutOfStockDate: Date
  turnoverRate: string // "Rápido", "Normal", "Lento"
  needsAttention: boolean
}

export async function getInventoryAnalysis(
  locationId: string,
  daysBack: number = 30
): Promise<InventoryAnalysisItem[]> {
  const now = new Date()
  const pastDate = new Date(now.getTime() - daysBack * 24 * 60 * 60 * 1000)

  const inventory = await prisma.inventory.findMany({
    where: { locationId },
    include: {
      item: {
        include: { category: true },
      },
    },
  })

  const analysis: InventoryAnalysisItem[] = []

  for (const inv of inventory) {
    if (!inv.item) continue

    // Calcular ventas del último mes
    const monthlySales = await prisma.saleItem.aggregate({
      where: {
        itemId: inv.itemId,
        sale: {
          locationId,
          createdAt: { gte: pastDate, lte: now },
          status: 'COMPLETED',
        },
      },
      _sum: { quantity: true },
    })

    const monthlySalesQty = monthlySales._sum.quantity || 0
    const dailyAvgSales = monthlySalesQty / daysBack

    const costPerUnit = new Decimal(inv.item.cost || 0)
    const salePrice = new Decimal(inv.item.price)
    const gainPerUnit = salePrice.minus(costPerUnit)
    const warehouseValue = costPerUnit.times(inv.quantity)
    const saleValue = salePrice.times(inv.quantity)

    // Calcular días hasta agotar stock
    const daysUntilOutOfStock = dailyAvgSales > 0 
      ? Math.ceil(inv.quantity / dailyAvgSales)
      : 999 // Si no hay ventas, asumir stock muy duradero

    const estimatedOutOfStockDate = new Date(now.getTime() + daysUntilOutOfStock * 24 * 60 * 60 * 1000)

    // Determinar velocidad de venta
    let turnoverRate = 'Lento'
    if (monthlySalesQty >= 10) turnoverRate = 'Muy rápido'
    else if (monthlySalesQty >= 5) turnoverRate = 'Rápido'
    else if (monthlySalesQty >= 1) turnoverRate = 'Normal'

    // Determinar si necesita atención
    const needsAttention = 
      daysUntilOutOfStock < 3 || 
      inv.quantity < inv.minQuantity ||
      gainPerUnit.isNegative()

    analysis.push({
      itemId: inv.itemId,
      itemName: inv.item.name,
      itemSku: inv.item.sku,
      categoryName: inv.item.category?.name,
      currentStock: inv.quantity,
      minStock: inv.minQuantity,
      costPerUnit,
      salePrice,
      gainPerUnit,
      warehouseValue,
      saleValue,
      monthlySalesQty,
      daysUntilOutOfStock,
      estimatedOutOfStockDate,
      turnoverRate,
      needsAttention,
    })
  }

  return analysis
}

export interface LocationComparison {
  itemId: string
  itemName: string
  locations: {
    locationId: string
    locationName: string
    stock: number
    monthlySales: number
    weeklyAverage: number
  }[]
}

export async function compareItemAcrossLocations(
  itemId: string,
  daysBack: number = 30
): Promise<LocationComparison | null> {
  const item = await prisma.catalogItem.findUnique({
    where: { id: itemId },
  })

  if (!item) return null

  const now = new Date()
  const pastDate = new Date(now.getTime() - daysBack * 24 * 60 * 60 * 1000)

  const inventory = await prisma.inventory.findMany({
    where: { itemId },
    include: { location: true },
  })

  const locations = await Promise.all(
    inventory.map(async (inv) => {
      const sales = await prisma.saleItem.aggregate({
        where: {
          itemId,
          sale: {
            locationId: inv.locationId,
            createdAt: { gte: pastDate, lte: now },
            status: 'COMPLETED',
          },
        },
        _sum: { quantity: true },
      })

      const monthlySales = sales._sum.quantity || 0
      return {
        locationId: inv.locationId,
        locationName: inv.location.name,
        stock: inv.quantity,
        monthlySales,
        weeklyAverage: monthlySales / (daysBack / 7),
      }
    })
  )

  return {
    itemId,
    itemName: item.name,
    locations,
  }
}
