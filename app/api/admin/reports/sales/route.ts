import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import { getSalesReport } from '@/lib/reports/queries'
import { hasPermission } from '@/lib/auth/permissions'

export async function GET(req: NextRequest) {
  try {
    const session = await auth()
    
    if (!session?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // Verificar permiso
    const hasAccess = await hasPermission(session.user.id, 'REPORTS_READ')
    if (!hasAccess) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const { searchParams } = new URL(req.url)
    const startDate = searchParams.get('startDate')
    const endDate = searchParams.get('endDate')
    const locationId = searchParams.get('locationId')
    const userId = searchParams.get('userId')
    const paymentMethod = searchParams.get('paymentMethod')

    if (!startDate || !endDate) {
      return NextResponse.json(
        { error: 'startDate y endDate son requeridos' },
        { status: 400 }
      )
    }

    const report = await getSalesReport({
      startDate: new Date(startDate),
      endDate: new Date(endDate),
      locationId: locationId || undefined,
      userId: userId || undefined,
      paymentMethod: paymentMethod || undefined,
    })

    return NextResponse.json(report)
  } catch (error) {
    console.error('Error fetching sales report:', error)
    return NextResponse.json(
      { error: 'Error fetching report' },
      { status: 500 }
    )
  }
}
