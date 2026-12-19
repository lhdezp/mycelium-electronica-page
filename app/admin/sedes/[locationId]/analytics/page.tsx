'use client'

import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import { Decimal } from 'decimal.js'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Download, AlertCircle, TrendingUp, TrendingDown, Package, DollarSign } from 'lucide-react'
import { toast } from 'sonner'
import { LineChart, Line, PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts'

interface KPI {
  salesToday: number
  salesThisMonth: number
  averageTicket: number
  profitThisMonth: number
  profitMarginThisMonth: number
}

interface InventoryItem {
  itemId: string
  itemName: string
  itemSku: string
  categoryName?: string
  currentStock: number
  minStock: number
  costPerUnit: number
  salePrice: number
  gainPerUnit: number
  warehouseValue: number
  saleValue: number
  monthlySalesQty: number
  daysUntilOutOfStock: number
  estimatedOutOfStockDate: string
  turnoverRate: string
  needsAttention: boolean
}

export default function LocationAnalyticsPage() {
  const params = useParams()
  const locationId = params.locationId as string

  const [kpis, setKpis] = useState<KPI | null>(null)
  const [inventory, setInventory] = useState<InventoryItem[]>([])
  const [loading, setLoading] = useState(true)
  const [categoryBreakdown, setCategoryBreakdown] = useState<any[]>([])
  const [topProducts, setTopProducts] = useState<any[]>([])

  useEffect(() => {
    const fetchData = async () => {
      try {
        setLoading(true)

        // Cargar KPIs
        const kpisRes = await fetch(`/api/admin/locations/${locationId}/kpis`)
        if (kpisRes.ok) {
          const kpisData = await kpisRes.json()
          setKpis(kpisData)
        }

        // Cargar análisis de inventario
        const invRes = await fetch(`/api/admin/locations/${locationId}/inventory-analysis`)
        if (invRes.ok) {
          const invData = await invRes.json()
          setInventory(invData)

          // Preparar datos para gráficos
          const categories = new Map()
          invData.forEach((item: InventoryItem) => {
            if (!categories.has(item.categoryName || 'Sin categoría')) {
              categories.set(item.categoryName || 'Sin categoría', 0)
            }
            categories.set(
              item.categoryName || 'Sin categoría',
              categories.get(item.categoryName || 'Sin categoría') + Number(item.saleValue)
            )
          })

          setCategoryBreakdown(
            Array.from(categories.entries()).map(([name, value]) => ({
              name,
              value: parseFloat(value.toFixed(2)),
            }))
          )

          // Top 5 productos por ventas
          setTopProducts(
            invData
              .sort((a: InventoryItem, b: InventoryItem) => b.monthlySalesQty - a.monthlySalesQty)
              .slice(0, 5)
              .map((item: InventoryItem) => ({
                name: item.itemName.substring(0, 15),
                ventas: item.monthlySalesQty,
                ganancia: parseFloat(Number(item.gainPerUnit).toFixed(2)),
              }))
          )
        }
      } catch (error) {
        toast.error('Error cargando datos')
      } finally {
        setLoading(false)
      }
    }

    if (locationId) {
      fetchData()
    }
  }, [locationId])

  const needsAttention = inventory.filter((item) => item.needsAttention)
  const lowStock = inventory.filter((item) => item.currentStock < item.minStock)
  const colors = ['#0387D1', '#81CF5F', '#3EB30D', '#FFA500', '#FF6B6B']

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-gray-600">Cargando datos...</p>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50 p-4 sm:p-8">
      <div className="max-w-7xl mx-auto">
        <h1 className="text-3xl font-bold text-gray-900 mb-8">Análisis de sede</h1>

        {/* KPIs */}
        {kpis && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 mb-8">
            <Card className="p-4 bg-gradient-to-br from-blue-50 to-blue-100">
              <p className="text-xs text-gray-600 mb-1">Hoy se vendió</p>
              <p className="text-2xl font-bold text-blue-600">₱{parseFloat(kpis.salesToday.toString()).toFixed(0)}</p>
            </Card>
            <Card className="p-4 bg-gradient-to-br from-green-50 to-green-100">
              <p className="text-xs text-gray-600 mb-1">Este mes</p>
              <p className="text-2xl font-bold text-green-600">₱{parseFloat(kpis.salesThisMonth.toString()).toFixed(0)}</p>
            </Card>
            <Card className="p-4 bg-gradient-to-br from-orange-50 to-orange-100">
              <p className="text-xs text-gray-600 mb-1">Venta promedio</p>
              <p className="text-2xl font-bold text-orange-600">₱{parseFloat(kpis.averageTicket.toString()).toFixed(0)}</p>
            </Card>
            <Card className="p-4 bg-gradient-to-br from-purple-50 to-purple-100">
              <p className="text-xs text-gray-600 mb-1">Ganancia total</p>
              <p className="text-2xl font-bold text-purple-600">₱{parseFloat(kpis.profitThisMonth.toString()).toFixed(0)}</p>
            </Card>
            <Card className="p-4 bg-gradient-to-br from-pink-50 to-pink-100">
              <p className="text-xs text-gray-600 mb-1">% de ganancia</p>
              <p className="text-2xl font-bold text-pink-600">{kpis.profitMarginThisMonth.toFixed(1)}%</p>
            </Card>
          </div>
        )}

        {/* Alertas */}
        {needsAttention.length > 0 && (
          <Card className="p-4 mb-8 border-red-200 bg-red-50">
            <div className="flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
              <div>
                <h3 className="font-semibold text-red-900 mb-1">⚠️ Productos que necesitan atención</h3>
                <div className="space-y-1">
                  {needsAttention.slice(0, 5).map((item) => (
                    <p key={item.itemId} className="text-sm text-red-800">
                      {item.itemName}: {item.daysUntilOutOfStock} días hasta agotar stock
                    </p>
                  ))}
                </div>
              </div>
            </div>
          </Card>
        )}

        {/* Gráficos */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-8">
          {categoryBreakdown.length > 0 && (
            <Card className="p-4">
              <h3 className="font-semibold text-gray-900 mb-4">Dónde está el dinero en estantería</h3>
              <ResponsiveContainer width="100%" height={300}>
                <PieChart>
                  <Pie
                    data={categoryBreakdown}
                    cx="50%"
                    cy="50%"
                    labelLine={false}
                    label={({ name, value }) => `${name}: ₱${value}`}
                    outerRadius={80}
                    fill="#8884d8"
                    dataKey="value"
                  >
                    {categoryBreakdown.map((_, index) => (
                      <Cell key={`cell-${index}`} fill={colors[index % colors.length]} />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
            </Card>
          )}

          {topProducts.length > 0 && (
            <Card className="p-4">
              <h3 className="font-semibold text-gray-900 mb-4">Productos más vendidos</h3>
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={topProducts}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="name" />
                  <YAxis />
                  <Tooltip />
                  <Bar dataKey="ventas" fill="#0387D1" />
                </BarChart>
              </ResponsiveContainer>
            </Card>
          )}
        </div>

        {/* Tabla de inventario */}
        <Card>
          <div className="p-4 border-b">
            <h3 className="font-semibold text-gray-900">Análisis de inventario</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-100">
                <tr>
                  <th className="px-4 py-3 text-left font-semibold text-gray-700">Producto</th>
                  <th className="px-4 py-3 text-right font-semibold text-gray-700">Stock</th>
                  <th className="px-4 py-3 text-right font-semibold text-gray-700">Ganancia/Unidad</th>
                  <th className="px-4 py-3 text-right font-semibold text-gray-700">Qué tan rápido se vende</th>
                  <th className="px-4 py-3 text-right font-semibold text-gray-700">Días que dura</th>
                  <th className="px-4 py-3 text-right font-semibold text-gray-700">¿Cuándo se acaba?</th>
                  <th className="px-4 py-3 text-center font-semibold text-gray-700">Alerta</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {inventory.map((item) => (
                  <tr key={item.itemId} className={item.needsAttention ? 'bg-red-50' : 'hover:bg-gray-50'}>
                    <td className="px-4 py-3 font-medium text-gray-900">{item.itemName}</td>
                    <td className="px-4 py-3 text-right text-gray-600">{item.currentStock}</td>
                    <td className="px-4 py-3 text-right font-semibold text-green-600">
                      ₱{Number(item.gainPerUnit).toFixed(2)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <span
                        className={`px-2 py-1 rounded text-xs font-semibold ${
                          item.turnoverRate === 'Muy rápido'
                            ? 'bg-green-100 text-green-800'
                            : item.turnoverRate === 'Rápido'
                              ? 'bg-blue-100 text-blue-800'
                              : item.turnoverRate === 'Normal'
                                ? 'bg-yellow-100 text-yellow-800'
                                : 'bg-gray-100 text-gray-800'
                        }`}
                      >
                        {item.turnoverRate}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-medium">{item.daysUntilOutOfStock} días</td>
                    <td className="px-4 py-3 text-right text-gray-600">
                      {new Date(item.estimatedOutOfStockDate).toLocaleDateString('es-AR')}
                    </td>
                    <td className="px-4 py-3 text-center">
                      {item.daysUntilOutOfStock < 3 ? (
                        <span className="text-lg">🔴</span>
                      ) : item.daysUntilOutOfStock < 7 ? (
                        <span className="text-lg">🟡</span>
                      ) : (
                        <span className="text-lg">✅</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </div>
  )
}
