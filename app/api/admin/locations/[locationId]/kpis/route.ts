import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import { getLocationKpis } from '@/lib/reports/queries'
import { hasLocationAccess } from '@/lib/auth/permissions'

export async function GET(
  req: NextRequest,
  { params }: { params: { locationId: string } }
) {
  try {
    const session = await auth()
    
    if (!session?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // Verificar acceso a la sede
    const hasAccess = await hasLocationAccess(session.user.id, params.locationId)
    if (!hasAccess) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const kpis = await getLocationKpis(params.locationId)

    return NextResponse.json(kpis)
  } catch (error) {
    console.error('Error fetching location KPIs:', error)
    return NextResponse.json(
      { error: 'Error fetching KPIs' },
      { status: 500 }
    )
  }
}
