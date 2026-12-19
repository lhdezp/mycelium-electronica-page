import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import { getInventoryAnalysis } from '@/lib/reports/queries'
import { hasLocationAccess } from '@/lib/auth/permissions'

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ locationId: string }> }
) {
  try {
    const { locationId } = await params
    const session = await auth()
    
    if (!session?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // Verificar acceso a la sede
    const hasAccess = await hasLocationAccess(session.user.id, locationId)
    if (!hasAccess) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const { searchParams } = new URL(req.url)
    const daysBack = parseInt(searchParams.get('daysBack') || '30')

    const analysis = await getInventoryAnalysis(locationId, daysBack)

    return NextResponse.json(
      analysis.map((item) => ({
        ...item,
        costPerUnit: item.costPerUnit.toNumber(),
        salePrice: item.salePrice.toNumber(),
        gainPerUnit: item.gainPerUnit.toNumber(),
        warehouseValue: item.warehouseValue.toNumber(),
        saleValue: item.saleValue.toNumber(),
      }))
    )
  } catch (error) {
    console.error('Error fetching inventory analysis:', error)
    return NextResponse.json(
      { error: 'Error fetching inventory analysis' },
      { status: 500 }
    )
  }
}
