import { useState, useEffect } from 'react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../components/ui/Card'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../components/ui/Table'
import { Input } from '../components/ui/Input'
import { Select } from '../components/ui/Select'
import { api, type ServiceStatus } from '../lib/api'
import { formatDuration, formatTimestamp, cn } from '../lib/utils'
import {
  Server,
  Play,
  Square,
  RotateCcw,
  Power,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Loader2,
  Terminal,
  Download,
  RefreshCw,
  Filter,
  X,
  ChevronUp,
  ChevronDown,
} from 'lucide-react'
import { useI18n } from '../i18n'

const actionButtons = [
  { action: 'start', labelKey: 'service.start', icon: Play, variant: 'success' as const, disabled: (s: ServiceStatus) => s.active },
  { action: 'stop', labelKey: 'service.stop', icon: Square, variant: 'destructive' as const, disabled: (s: ServiceStatus) => !s.active },
  { action: 'restart', labelKey: 'service.restart', icon: RotateCcw, variant: 'primary' as const, disabled: (s: ServiceStatus) => !s.active },
  { action: 'reload', labelKey: 'service.reload', icon: RefreshCw, variant: 'outline' as const, disabled: (s: ServiceStatus) => !s.active },
] as const

const sinceOptions = [
  { value: '1 hour ago', labelKey: 'service.sinceOptions.1hour' },
  { value: '6 hours ago', labelKey: 'service.sinceOptions.6hours' },
  { value: '24 hours ago', labelKey: 'service.sinceOptions.24hours' },
  { value: '7 days ago', labelKey: 'service.sinceOptions.7days' },
] as const

export function Service() {
  const { t, tCommon } = useI18n()
  const [serviceStatus, setServiceStatus] = useState<ServiceStatus | null>(null)
  const [logs, setLogs] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [actionLoading, setActionLoading] = useState<string | null>(null)
  const [logLoading, setLogLoading] = useState(false)
  const [since, setSince] = useState('1 hour ago')
  const [logFilter, setLogFilter] = useState('')
  const [followLogs, setFollowLogs] = useState(false)
  const [lines, setLines] = useState(200)
  
  const fetchStatus = async () => {
    try {
      const data = await api.getDashboard()
      setServiceStatus(data.service_status ?? null)
    } catch (err) {
      console.error('Failed to fetch service status:', err)
    }
  }
  
  const fetchLogs = async () => {
    setLogLoading(true)
    try {
      const data = await api.getLogs(lines, since)
      setLogs(data.logs)
    } catch (err) {
      console.error('Failed to fetch logs:', err)
    } finally {
      setLogLoading(false)
    }
  }
  
  const handleAction = async (action: string) => {
    setActionLoading(action)
    try {
      await api.controlService(action as any)
      await fetchStatus()
      await fetchLogs()
    } catch (err) {
      alert(`${tCommon('error')}: ${err instanceof Error ? err.message : tCommon('error')}`)
    } finally {
      setActionLoading(null)
    }
  }
  
  useEffect(() => {
    fetchStatus()
    fetchLogs()
    const interval = setInterval(fetchStatus, 10000)
    return () => clearInterval(interval)
  }, [])
  
  useEffect(() => {
    if (followLogs) {
      const interval = setInterval(fetchLogs, 5000)
      return () => clearInterval(interval)
    }
  }, [followLogs])
  
  const filteredLogs = logs
    .filter(line => !logFilter || line.toLowerCase().includes(logFilter.toLowerCase()))
    .slice(-lines)
  
  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{t('service.title')}</h1>
          <p className="text-muted-foreground">
            {t('service.subtitle')}
          </p>
        </div>
        <Button onClick={fetchStatus} variant="outline" disabled={loading}>
          <RefreshCw className="h-4 w-4 mr-2" />
          {tCommon('refresh')}
        </Button>
      </div>
      
      {/* Service Status & Controls */}
      <div className="grid gap-4 lg:grid-cols-3">
        {/* Status Card */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Server className="h-5 w-5" />
              {t('service.serviceStatus')}
            </CardTitle>
            <CardDescription>{t('service.nclaudeProxy')}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Main Status */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 p-4 rounded-lg bg-muted/50">
              <div className="flex items-center gap-4">
                <div className={cn(
                  'h-12 w-12 rounded-xl flex items-center justify-center',
                  serviceStatus?.active 
                    ? 'bg-green-100 dark:bg-green-900/30' 
                    : 'bg-red-100 dark:bg-red-900/30'
                )}>
                  {serviceStatus?.active ? (
                    <CheckCircle2 className="h-6 w-6 text-green-600 dark:text-green-400" />
                  ) : (
                    <XCircle className="h-6 w-6 text-red-600 dark:text-red-400" />
                  )}
                </div>
                <div>
                  <p className="text-2xl font-bold">
                    {serviceStatus?.active ? t('service.running') : t('service.stopped')}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {serviceStatus?.enabled ? t('service.enabledAutoStart') : t('service.disabled')}
                  </p>
                </div>
              </div>
              
              {/* Action Buttons */}
              <div className="flex flex-wrap gap-2">
                {actionButtons.map(({ action, labelKey, icon: Icon, variant, disabled }) => (
                  <Button
                    key={action}
                    variant={variant}
                    onClick={() => handleAction(action)}
                    disabled={disabled(serviceStatus!) || actionLoading === action}
                    className="gap-2"
                  >
                    {actionLoading === action ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Icon className="h-4 w-4" />
                    )}
                    {t(labelKey)}
                  </Button>
                ))}
              </div>
            </div>
            
            {/* Details Grid */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="p-3 rounded-lg bg-muted/50">
                <p className="text-xs text-muted-foreground uppercase tracking-wider">{t('service.uptime')}</p>
                <p className="font-mono text-lg font-medium">
                  {serviceStatus?.uptime_seconds ? formatDuration(serviceStatus.uptime_seconds) : tCommon('none')}
                </p>
              </div>
              <div className="p-3 rounded-lg bg-muted/50">
                <p className="text-xs text-muted-foreground uppercase tracking-wider">{t('service.memory')}</p>
                <p className="font-mono text-lg font-medium">
                  {serviceStatus?.memory_mb ? serviceStatus.memory_mb.toFixed(1) + ' MB' : tCommon('none')}
                </p>
              </div>
              <div className="p-3 rounded-lg bg-muted/50">
                <p className="text-xs text-muted-foreground uppercase tracking-wider">{t('service.cpu')}</p>
                <p className="font-mono text-lg font-medium">
                  {serviceStatus?.cpu_percent ? serviceStatus.cpu_percent.toFixed(1) + '%' : tCommon('none')}
                </p>
              </div>
              <div className="p-3 rounded-lg bg-muted/50">
                <p className="text-xs text-muted-foreground uppercase tracking-wider">{t('service.restarts1h')}</p>
                <p className="font-mono text-lg font-medium text-amber-600 dark:text-amber-400">
                  {serviceStatus?.restarts || 0}
                </p>
              </div>
            </div>
            
            {/* Additional Info */}
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <p className="text-muted-foreground">{t('service.mainPid')}</p>
                <p className="font-mono">{serviceStatus?.main_pid || tCommon('none')}</p>
              </div>
              <div>
                <p className="text-muted-foreground">{t('service.serviceFile')}</p>
                <p className="font-mono text-xs truncate">~/.config/systemd/user/nclaude.service</p>
              </div>
            </div>
          </CardContent>
        </Card>
        
        {/* Quick Actions */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Terminal className="h-5 w-5" />
              {t('service.quickCommands')}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <div className="p-3 rounded-lg bg-muted font-mono text-sm space-y-1">
              <p className="text-green-600 dark:text-green-400">$ systemctl --user start nclaude</p>
              <p className="text-red-600 dark:text-red-400">$ systemctl --user stop nclaude</p>
              <p className="text-blue-600 dark:text-blue-400">$ systemctl --user restart nclaude</p>
              <p className="text-amber-600 dark:text-amber-400">$ systemctl --user status nclaude</p>
              <p className="text-muted-foreground">$ journalctl --user -u nclaude -f</p>
            </div>
          </CardContent>
        </Card>
      </div>
      
      {/* Logs Section */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Terminal className="h-5 w-5" />
              {t('service.serviceLogs')}
            </CardTitle>
            <CardDescription>{t('service.realTimeJournalctl')}</CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Select value={since} onChange={e => { setSince(e.target.value); fetchLogs(); }} className="w-40">
              {sinceOptions.map(opt => <option key={opt.value} value={opt.value}>{t(opt.labelKey)}</option>)}
            </Select>
            <Input
              placeholder={t('service.filterLogs')}
              value={logFilter}
              onChange={e => setLogFilter(e.target.value)}
              className="w-48"
            />
            <Button variant="outline" size="sm" onClick={fetchLogs} disabled={logLoading}>
              <RefreshCw className="h-4 w-4" />
            </Button>
            <Button 
              variant={followLogs ? 'primary' : 'outline'} 
              size="sm" 
              onClick={() => setFollowLogs(!followLogs)}
              className="gap-1"
            >
              {followLogs ? <X className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              {followLogs ? t('service.stopFollowing') : t('service.follow')}
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="relative">
            <div className="h-96 overflow-y-auto scrollbar-thin font-mono text-sm bg-dark-950 rounded p-4">
              <pre className="whitespace-pre-wrap text-dark-100">
                {filteredLogs.length === 0 ? (
                  <span className="text-dark-500">{t('service.noLogsFound')}</span>
                ) : (
                  filteredLogs.map((line, i) => (
                    <div key={i} className="border-b border-dark-800 py-1 last:border-0">
                      {line}
                    </div>
                  ))
                )}
              </pre>
            </div>
            {followLogs && (
              <div className="absolute bottom-4 right-4 bg-primary text-primary-foreground px-3 py-1 rounded-full text-xs flex items-center gap-1 animate-pulse">
                <span className="h-2 w-2 rounded-full bg-current animate-pulse" />
                {t('service.follow')}
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}