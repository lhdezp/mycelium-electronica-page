import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import { generateInvoicePDF } from '@/lib/invoices/pdf-generator'
import { db } from '@/lib/db'

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ saleId: string }> }
) {
  try {
    const { saleId } = await params
    const session = await auth()
    
    if (!session?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // Verificar que el usuario pueda acceder a esta venta
    const sale = await db.sale.findUnique({
      where: { id: saleId },
    })

    if (!sale) {
      return NextResponse.json({ error: 'Venta no encontrada' }, { status: 404 })
    }

    // Generar PDF
    const pdfBuffer = await generateInvoicePDF(saleId)

    return new NextResponse(new Uint8Array(pdfBuffer), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="factura-${sale.code}.pdf"`,
        'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
      },
    })
  } catch (error) {
    console.error('Error generating invoice PDF:', error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Error generating PDF' },
      { status: 500 }
    )
  }
}
