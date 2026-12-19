'use client'

import { FileText, Download } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

interface InvoiceDownloadButtonProps {
  saleId: string
  saleName: string
  size?: 'sm' | 'md' | 'lg'
}

export function InvoiceDownloadButton({
  saleId,
  saleName,
  size = 'sm',
}: InvoiceDownloadButtonProps) {
  const [loading, setLoading] = useState(false)

  const handleDownload = async () => {
    setLoading(true)
    try {
      const response = await fetch(`/api/admin/sales/${saleId}/invoice`)
      if (!response.ok) throw new Error('Error downloading invoice')

      const blob = await response.blob()
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `factura-${saleName}.pdf`
      a.click()
      window.URL.revokeObjectURL(url)
      toast.success('Factura descargada')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Error downloading invoice')
    } finally {
      setLoading(false)
    }
  }

  const sizeClasses = {
    sm: 'w-4 h-4',
    md: 'w-5 h-5',
    lg: 'w-6 h-6',
  }

  return (
    <button
      onClick={handleDownload}
      disabled={loading}
      className="inline-flex items-center gap-1 text-blue-600 hover:text-blue-700 disabled:opacity-50"
      title="Descargar factura en PDF"
    >
      {loading ? (
        <div className={`${sizeClasses[size]} animate-spin`}>
          <svg className="w-full h-full" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
          </svg>
        </div>
      ) : (
        <Download className={sizeClasses[size]} />
      )}
    </button>
  )
}
