import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import { compareItemAcrossLocations } from '@/lib/reports/queries'
import { hasPermission } from '@/lib/auth/permissions'

export async function GET(req: NextRequest) {
  try {
    const session = await auth()
    
    if (!session?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // Solo admin puede comparar entre sedes
    const hasAccess = await hasPermission(session.user.id, 'LOCATIONS_MANAGE')
    if (!hasAccess) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const { searchParams } = new URL(req.url)
    const itemId = searchParams.get('itemId')
    const daysBack = parseInt(searchParams.get('daysBack') || '30')

    if (!itemId) {
      return NextResponse.json(
        { error: 'itemId es requerido' },
        { status: 400 }
      )
    }

    const comparison = await compareItemAcrossLocations(itemId, daysBack)

    if (!comparison) {
      return NextResponse.json(
        { error: 'Producto no encontrado' },
        { status: 404 }
      )
    }

    return NextResponse.json(comparison)
  } catch (error) {
    console.error('Error comparing items:', error)
    return NextResponse.json(
      { error: 'Error comparing items' },
      { status: 500 }
    )
  }
}
