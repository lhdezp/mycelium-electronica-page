'use client'

import { useState } from 'react'
import { format, subMonths } from 'date-fns'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Download, Loader2 } from 'lucide-react'
import { toast } from 'sonner'

interface ReportFilters {
  startDate: string
  endDate: string
  locationId?: string
  userId?: string
  paymentMethod?: string
}

interface ReportItem {
  itemId: string
  itemName: string
  itemSku: string
  categoryName?: string
  quantitySold: number
  totalRevenue: number
  totalCost: number
  totalProfit: number
  profitMargin: number
}

export default function AdvancedReportsPage() {
  const [filters, setFilters] = useState<ReportFilters>({
    startDate: format(subMonths(new Date(), 1), 'yyyy-MM-dd'),
    endDate: format(new Date(), 'yyyy-MM-dd'),
  })

  const [report, setReport] = useState<ReportItem[]>([])
  const [loading, setLoading] = useState(false)
  const [exporting, setExporting] = useState(false)

  const handleFilterChange = (key: keyof ReportFilters, value: string) => {
    setFilters((prev) => ({
      ...prev,
      [key]: value || undefined,
    }))
  }

  const handleShowReport = async () => {
    if (!filters.startDate || !filters.endDate) {
      toast.error('Especificá las fechas')
      return
    }

    setLoading(true)
    try {
      const params = new URLSearchParams()
      params.append('startDate', filters.startDate)
      params.append('endDate', filters.endDate)
      if (filters.locationId) params.append('locationId', filters.locationId)
      if (filters.userId) params.append('userId', filters.userId)
      if (filters.paymentMethod) params.append('paymentMethod', filters.paymentMethod)

      const response = await fetch(`/api/admin/reports/sales?${params}`)
      if (!response.ok) throw new Error('Error loading report')

      const data = await response.json()
      setReport(data)
      toast.success(`Se cargaron ${data.length} productos`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Error loading report')
    } finally {
      setLoading(false)
    }
  }

  const handleExportExcel = async () => {
    if (!filters.startDate || !filters.endDate) {
      toast.error('Especificá las fechas')
      return
    }

    setExporting(true)
    try {
      const params = new URLSearchParams()
      params.append('startDate', filters.startDate)
      params.append('endDate', filters.endDate)
      if (filters.locationId) params.append('locationId', filters.locationId)
      if (filters.userId) params.append('userId', filters.userId)
      if (filters.paymentMethod) params.append('paymentMethod', filters.paymentMethod)

      const response = await fetch(`/api/admin/reports/sales/export?${params}`)
      if (!response.ok) throw new Error('Error generating Excel')

      const blob = await response.blob()
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `reporte-ventas-${format(new Date(), 'yyyy-MM-dd')}.xlsx`
      a.click()
      window.URL.revokeObjectURL(url)
      toast.success('Excel descargado')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Error generating Excel')
    } finally {
      setExporting(false)
    }
  }

  const totalQty = report.reduce((sum, item) => sum + item.quantitySold, 0)
  const totalRevenue = report.reduce((sum, item) => sum + item.totalRevenue, 0)
  const totalCost = report.reduce((sum, item) => sum + item.totalCost, 0)
  const totalProfit = report.reduce((sum, item) => sum + item.totalProfit, 0)

  return (
    <div className="min-h-screen bg-gray-50 p-4 sm:p-8">
      <div className="max-w-7xl mx-auto">
        <h1 className="text-3xl font-bold text-gray-900 mb-8">Reportes avanzados</h1>

        {/* Filtros */}
        <Card className="p-6 mb-8">
          <h2 className="text-lg font-semibold mb-4">Filtros</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Desde esta fecha
              </label>
              <input
                type="date"
                value={filters.startDate}
                onChange={(e) => handleFilterChange('startDate', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Hasta esta fecha
              </label>
              <input
                type="date"
                value={filters.endDate}
                onChange={(e) => handleFilterChange('endDate', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Método de pago (opcional)
              </label>
              <select
                value={filters.paymentMethod || ''}
                onChange={(e) => handleFilterChange('paymentMethod', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              >
                <option value="">- Todos -</option>
                <option value="CASH">Efectivo</option>
                <option value="TRANSFER">Transferencia</option>
                <option value="CARD">Tarjeta</option>
                <option value="OTHER">Otro</option>
              </select>
            </div>
          </div>

          <div className="flex gap-3">
            <Button
              onClick={handleShowReport}
              disabled={loading}
              className="bg-blue-600 hover:bg-blue-700 text-white"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Cargando...
                </>
              ) : (
                'Mostrar resultados'
              )}
            </Button>

            <Button
              onClick={handleExportExcel}
              disabled={report.length === 0 || exporting}
              variant="outline"
            >
              {exporting ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Generando...
                </>
              ) : (
                <>
                  <Download className="w-4 h-4 mr-2" />
                  Descargar como Excel
                </>
              )}
            </Button>
          </div>
        </Card>

        {/* Resultados */}
        {report.length > 0 && (
          <>
            {/* Resumen */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
              <Card className="p-4 bg-blue-50">
                <p className="text-sm text-gray-600 mb-1">Cantidad vendida</p>
                <p className="text-2xl font-bold text-blue-600">{totalQty}</p>
              </Card>
              <Card className="p-4 bg-green-50">
                <p className="text-sm text-gray-600 mb-1">Dinero que entró</p>
                <p className="text-2xl font-bold text-green-600">₱{totalRevenue.toFixed(2)}</p>
              </Card>
              <Card className="p-4 bg-orange-50">
                <p className="text-sm text-gray-600 mb-1">Dinero que costó</p>
                <p className="text-2xl font-bold text-orange-600">₱{totalCost.toFixed(2)}</p>
              </Card>
              <Card className="p-4 bg-purple-50">
                <p className="text-sm text-gray-600 mb-1">Ganancia total</p>
                <p className="text-2xl font-bold text-purple-600">₱{totalProfit.toFixed(2)}</p>
              </Card>
            </div>

            {/* Tabla */}
            <Card className="overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-100">
                    <tr>
                      <th className="px-4 py-3 text-left text-sm font-semibold text-gray-700">Producto</th>
                      <th className="px-4 py-3 text-left text-sm font-semibold text-gray-700">Categoría</th>
                      <th className="px-4 py-3 text-right text-sm font-semibold text-gray-700">Cantidad</th>
                      <th className="px-4 py-3 text-right text-sm font-semibold text-gray-700">Dinero que entró</th>
                      <th className="px-4 py-3 text-right text-sm font-semibold text-gray-700">Dinero que costó</th>
                      <th className="px-4 py-3 text-right text-sm font-semibold text-gray-700">Ganancia</th>
                      <th className="px-4 py-3 text-right text-sm font-semibold text-gray-700">% de ganancia</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {report.map((item) => (
                      <tr key={item.itemId} className="hover:bg-gray-50">
                        <td className="px-4 py-3 text-sm">{item.itemName}</td>
                        <td className="px-4 py-3 text-sm text-gray-600">{item.categoryName || '-'}</td>
                        <td className="px-4 py-3 text-sm text-right font-medium">{item.quantitySold}</td>
                        <td className="px-4 py-3 text-sm text-right">₱{item.totalRevenue.toFixed(2)}</td>
                        <td className="px-4 py-3 text-sm text-right">₱{item.totalCost.toFixed(2)}</td>
                        <td className="px-4 py-3 text-sm text-right font-medium text-green-600">
                          ₱{item.totalProfit.toFixed(2)}
                        </td>
                        <td className="px-4 py-3 text-sm text-right font-medium">{item.profitMargin.toFixed(1)}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </>
        )}

        {report.length === 0 && !loading && (
          <Card className="p-8 text-center">
            <p className="text-gray-600">Aún no hay resultados. Probá con otros filtros.</p>
          </Card>
        )}
      </div>
    </div>
  )
}
