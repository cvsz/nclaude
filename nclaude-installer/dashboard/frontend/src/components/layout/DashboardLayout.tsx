import { Outlet } from 'react-router-dom'
import { Sidebar } from './Sidebar'
import { Header } from './Header'
import { useDashboard } from '../../hooks/useDashboard'
import type { ServiceStatus, LiteLLMHealth } from '../../types'

// Default service status for when data is not loaded yet
const defaultServiceStatus: ServiceStatus = {
  service_name: 'nclaude.service',
  active: false,
  enabled: false,
  status_text: 'Loading...',
  uptime_seconds: null,
  memory_mb: null,
  cpu_percent: null,
  main_pid: null,
  restarts: 0,
}

const defaultLiteLLMHealth: LiteLLMHealth = {
  healthy: false,
  liveliness: false,
  readiness: false,
  response_time_ms: null,
  version: null,
  models_loaded: null,
  error: null,
}

export function DashboardLayout() {
  const { serviceStatus, litellmHealth, refresh } = useDashboard()
  
  return (
    <div className="min-h-screen bg-background dark:bg-dark-950">
      <Sidebar />
      <div className="lg:pl-64">
        <Header
          serviceStatus={serviceStatus ?? defaultServiceStatus}
          litellmHealth={litellmHealth ?? defaultLiteLLMHealth}
          onRefresh={refresh}
        />
        <main className="p-6">
          <Outlet />
        </main>
      </div>
    </div>
  )
}