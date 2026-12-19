import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import { getLocationKpis } from '@/lib/reports/queries'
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

    const kpis = await getLocationKpis(locationId)

    return NextResponse.json({
      salesToday: kpis.salesToday.toNumber(),
      salesThisMonth: kpis.salesThisMonth.toNumber(),
      averageTicket: kpis.averageTicket.toNumber(),
      profitThisMonth: kpis.profitThisMonth.toNumber(),
      profitMarginThisMonth: kpis.profitMarginThisMonth,
    })
  } catch (error) {
    console.error('Error fetching location KPIs:', error)
    return NextResponse.json(
      { error: 'Error fetching KPIs' },
      { status: 500 }
    )
  }
}
