import { prisma } from '@/lib/prisma'
import { Permission } from '@prisma/client'

export async function hasPermission(userId: string, permission: Permission): Promise<boolean> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { permissions: true },
  })

  if (!user) return false
  
  // Los admins tienen todos los permisos
  if (user.role === 'ADMIN') return true
  
  return user.permissions.some((p) => p.permission === permission)
}

export async function hasLocationAccess(userId: string, locationId: string, write: boolean = false): Promise<boolean> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { locationAccess: true },
  })

  if (!user) return false
  
  // Los admins tienen acceso a todas las sedes
  if (user.role === 'ADMIN') return true
  
  const access = user.locationAccess.find((a) => a.locationId === locationId)
  
  if (!access) return false
  
  if (write && !access.canWrite) return false
  
  return true
}
