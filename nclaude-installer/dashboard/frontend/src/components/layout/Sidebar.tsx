import { NavLink, useLocation } from 'react-router-dom'
import { cn } from '../../lib/utils'
import {
  LayoutDashboard,
  Server,
  Database,
  History,
  Settings,
  AlertTriangle,
  CheckCircle2,
  Zap,
  HardDrive,
  RefreshCw,
  TrendingUp,
} from 'lucide-react'
import { useI18n } from '../../i18n'

export function Sidebar() {
  const location = useLocation()
  const { t } = useI18n()
  
  const navigation = [
    { name: t('navigation.overview'), href: '/', icon: LayoutDashboard },
    { name: t('navigation.models'), href: '/models', icon: Database },
    { name: t('navigation.service'), href: '/service', icon: Server },
    { name: t('navigation.history'), href: '/history', icon: History },
    { name: t('navigation.config'), href: '/config', icon: Settings },
    { name: t('navigation.backups'), href: '/backups', icon: HardDrive },
  ]

  return (
    <aside className="fixed left-0 top-0 z-40 h-screen w-64 border-r border-border bg-card transition-all duration-300 dark:bg-dark-900">
      <div className="flex h-full flex-col">
        {/* Logo/Brand */}
        <div className="flex h-16 items-center gap-2 border-b border-border px-6">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Zap className="h-5 w-5" />
          </div>
          <span className="text-xl font-bold tracking-tight">nclaude</span>
        </div>
        
        {/* Navigation */}
        <nav className="flex-1 space-y-1 p-4 overflow-y-auto">
          {navigation.map((item) => {
            const isActive = location.pathname === item.href || 
              (item.href !== '/' && location.pathname.startsWith(item.href))
            const Icon = item.icon
            
            return (
              <NavLink
                key={item.name}
                to={item.href}
                className={({ isActive: active }) => cn(
                  'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                  active
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground'
                )}
              >
                <Icon className="h-5 w-5 flex-shrink-0" aria-hidden="true" />
                {item.name}
              </NavLink>
            )
          })}
        </nav>
        
        {/* Status Indicators */}
        <div className="border-t border-border p-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground">{t('sidebar.status')}</span>
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-green-500 animate-pulse" />
                <span className="font-medium text-green-600 dark:text-green-400">{t('sidebar.live')}</span>
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground">{t('sidebar.autoRefresh')}</span>
              <span className="flex items-center gap-1.5">
                <RefreshCw className="h-3 w-3 text-muted-foreground animate-spin-slow" />
                <span className="font-medium">{t('sidebar.refreshInterval')}</span>
              </span>
            </div>
          </div>
        </div>
      </div>
    </aside>
  )
}