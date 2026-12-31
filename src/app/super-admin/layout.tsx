import RoleGuard from '@/components/RoleGuard'
import SuperAdminShell from '@/components/SuperAdminShell'

export default function SuperAdminRouteLayout({ children }: { children: React.ReactNode }) {
  return <RoleGuard allowedRoles={['SUPER_ADMIN']}><SuperAdminShell>{children}</SuperAdminShell></RoleGuard>
}
