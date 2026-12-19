import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import { generateSalesReportExcel } from '@/lib/reports/excel-generator'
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

    const excelBuffer = await generateSalesReportExcel({
      startDate: new Date(startDate),
      endDate: new Date(endDate),
      locationId: locationId || undefined,
      userId: userId || undefined,
      paymentMethod: paymentMethod || undefined,
    })

    const fileName = `reporte-ventas-${new Date().toISOString().split('T')[0]}.xlsx`

    return new NextResponse(new Uint8Array(excelBuffer), {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${fileName}"`,
        'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
      },
    })
  } catch (error) {
    console.error('Error generating Excel report:', error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Error generating report' },
      { status: 500 }
    )
  }
}
