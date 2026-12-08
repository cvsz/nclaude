import { useMemo } from 'react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../components/ui/Card'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../components/ui/Table'
import { Skeleton } from '../components/ui/Skeleton'
import { useDashboard } from '../hooks/useDashboard'
import { formatDuration, formatTimestamp, formatRelativeTime, getStateColor, cn } from '../lib/utils'
import {
  Server,
  Database,
  Zap,
  Clock,
  TrendingUp,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  HelpCircle,
  Lock,
  ShieldOff,
  AlertTriangle as AlertTriangleIcon,
  SearchX,
  WifiOff,
  Archive,
  ExternalLink,
  RefreshCw,
} from 'lucide-react'
import { useI18n } from '../i18n'

const StateIcon = ({ state }: { state: string }) => {
  const icons: Record<string, any> = {
    ACTIVE: CheckCircle2,
    EOL: Archive,
    AUTH_ERROR: Lock,
    FORBIDDEN: ShieldOff,
    RATE_LIMITED: AlertTriangleIcon,
    NOT_FOUND: SearchX,
    NETWORK_ERROR: WifiOff,
    INCONCLUSIVE: HelpCircle,
    UNAVAILABLE: XCircle,
  }
  const Icon = icons[state] || XCircle
  return <Icon className="h-4 w-4" />
}

export function Overview() {
  const { t, tCommon } = useI18n()
  const { data, loading, error, refresh, serviceStatus, litellmHealth, probeResult, systemMetrics } = useDashboard()
  
  // Key metrics
  const metrics = useMemo(() => {
    if (!probeResult) return null
    const active = probeResult.results.filter(m => m.state === 'ACTIVE')
    const primary = active.find(m => m.is_primary)
    const fallbacks = active.filter(m => m.is_fallback)
    return {
      totalModels: probeResult.results.length,
      activeModels: active.length,
      primaryModel: primary?.model_id || 'None',
      fallbackCount: fallbacks.length,
      lastProbe: probeResult.checked_at_epoch,
      avgLatency: probeResult.model_latencies 
        ? Object.values(probeResult.model_latencies).reduce((a, b) => a + b, 0) / Object.keys(probeResult.model_latencies).length
        : null,
    }
  }, [probeResult])
  
  if (loading) {
    return (
      <div className="space-y-6 animate-fade-in">
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map(i => (
            <Card key={i}><CardContent className="h-24"><Skeleton className="h-full w-full" /></CardContent></Card>
          ))}
        </div>
        <Card><CardContent className="h-64"><Skeleton className="h-full w-full" /></CardContent></Card>
      </div>
    )
  }
  
  if (error) {
    return (
      <div className="text-center py-12">
        <AlertTriangle className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
        <h3 className="text-lg font-medium mb-2">{t('overview.failedToLoad') || 'Failed to load dashboard'}</h3>
        <p className="text-muted-foreground mb-4">{error}</p>
        <Button onClick={refresh}>{tCommon('retry')}</Button>
      </div>
    )
  }
  
  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{t('overview.title')}</h1>
          <p className="text-muted-foreground">
            {t('overview.subtitle')}
          </p>
        </div>
        <Button onClick={refresh} variant="outline" className="gap-2">
          <RefreshCw className="h-4 w-4" />
          {tCommon('refresh')}
        </Button>
      </div>
      
      {/* Key Metrics Cards */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{t('overview.totalModels')}</CardTitle>
            <Database className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{metrics?.totalModels || 0}</div>
            <p className="text-xs text-muted-foreground">{t('overview.inRegistry')}</p>
          </CardContent>
        </Card>
        
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{t('overview.activeModels')}</CardTitle>
            <CheckCircle2 className="h-4 w-4 text-green-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-600 dark:text-green-400">{metrics?.activeModels || 0}</div>
            <p className="text-xs text-muted-foreground">{t('overview.passingProbe')}</p>
          </CardContent>
        </Card>
        
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{t('overview.fallbackChain')}</CardTitle>
            <Zap className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{metrics?.fallbackCount || 0}</div>
            <p className="text-xs text-muted-foreground">{t('overview.configuredFallbacks')}</p>
          </CardContent>
        </Card>
        
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{t('overview.avgLatency')}</CardTitle>
            <Clock className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{metrics?.avgLatency ? metrics.avgLatency.toFixed(2) + 's' : tCommon('none')}</div>
            <p className="text-xs text-muted-foreground">{t('overview.acrossActiveModels')}</p>
          </CardContent>
        </Card>
      </div>
      
      {/* Service & Proxy Status */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {/* Systemd Service */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Server className="h-5 w-5" />
              {t('overview.systemdService')}
            </CardTitle>
            <CardDescription>{t('overview.nclaudeProxyService')}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">{tCommon('active')}</span>
              <Badge variant={serviceStatus?.active ? 'success' : 'error'} className="gap-1">
                {serviceStatus?.active ? (
                  <>
                    <CheckCircle2 className="h-3 w-3" />
                    {tCommon('running')}
                  </>
                ) : (
                  <>
                    <XCircle className="h-3 w-3" />
                    {tCommon('stopped')}
                  </>
                )}
              </Badge>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">{tCommon('enabled')}</span>
              <Badge variant={serviceStatus?.enabled ? 'success' : 'default'} className="gap-1">
                {serviceStatus?.enabled ? tCommon('yes') : tCommon('no')}
              </Badge>
            </div>
            {serviceStatus?.uptime_seconds && (
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">{t('overview.uptime')}</span>
                <span className="font-mono text-sm">{formatDuration(serviceStatus.uptime_seconds)}</span>
              </div>
            )}
            {serviceStatus?.memory_mb && (
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">{t('overview.memory')}</span>
                <span className="font-mono text-sm">{serviceStatus.memory_mb.toFixed(1)} MB</span>
              </div>
            )}
            {serviceStatus?.cpu_percent && (
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">{t('overview.cpu')}</span>
                <span className="font-mono text-sm">{serviceStatus.cpu_percent.toFixed(1)}%</span>
              </div>
            )}
            {serviceStatus?.restarts && serviceStatus.restarts > 0 && (
              <div className="flex items-center justify-between text-amber-600 dark:text-amber-400">
                <span className="text-sm">{t('overview.restarts')}</span>
                <span className="font-mono text-sm">{serviceStatus.restarts}</span>
              </div>
            )}
          </CardContent>
        </Card>
        
        {/* LiteLLM Proxy */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Zap className="h-5 w-5" />
              {t('overview.litellmProxy')}
            </CardTitle>
            <CardDescription>{t('overview.anthropicCompatibleApi')}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">{t('overview.health')}</span>
              <Badge variant={litellmHealth?.healthy ? 'success' : 'error'} className="gap-1">
                {litellmHealth?.healthy ? (
                  <>
                    <CheckCircle2 className="h-3 w-3" />
                    {tCommon('healthy')}
                  </>
                ) : (
                  <>
                    <XCircle className="h-3 w-3" />
                    {tCommon('unhealthy')}
                  </>
                )}
              </Badge>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">{t('overview.liveliness')}</span>
              <Badge variant={litellmHealth?.liveliness ? 'success' : 'error'}>
                {litellmHealth?.liveliness ? tCommon('yes') : tCommon('no')}
              </Badge>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">{t('overview.readiness')}</span>
              <Badge variant={litellmHealth?.readiness ? 'success' : 'error'}>
                {litellmHealth?.readiness ? t('overview.ready') : t('overview.notReady')}
              </Badge>
            </div>
            {litellmHealth?.response_time_ms && (
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">{t('overview.responseTime')}</span>
                <span className="font-mono text-sm">{litellmHealth.response_time_ms.toFixed(1)} ms</span>
              </div>
            )}
            {litellmHealth?.models_loaded !== null && litellmHealth?.models_loaded !== undefined && (
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">{t('overview.modelsLoaded')}</span>
                <span className="font-mono text-sm">{litellmHealth.models_loaded}</span>
              </div>
            )}
            {litellmHealth?.version && (
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">{t('overview.version')}</span>
                <span className="font-mono text-sm">{litellmHealth.version}</span>
              </div>
            )}
            {litellmHealth?.error && (
              <div className="text-sm text-red-600 dark:text-red-400">
                {litellmHealth.error}
              </div>
            )}
          </CardContent>
        </Card>
        
        {/* System Resources */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <TrendingUp className="h-5 w-5" />
              {t('overview.systemResources')}
            </CardTitle>
            <CardDescription>{t('overview.hostSystemMetrics')}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {systemMetrics ? (
              <>
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">{t('overview.cpuUsage')}</span>
                    <span className="font-mono text-sm">{systemMetrics.cpu_percent.toFixed(1)}%</span>
                  </div>
                  <div className="h-2 bg-muted rounded-full overflow-hidden">
                    <div 
                      className="h-full bg-primary transition-all duration-300" 
                      style={{ width: `${systemMetrics.cpu_percent}%` }}
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">{t('overview.memoryUsage')}</span>
                    <span className="font-mono text-sm">{systemMetrics.memory_percent.toFixed(1)}%</span>
                  </div>
                  <div className="h-2 bg-muted rounded-full overflow-hidden">
                    <div 
                      className="h-full bg-blue-500 transition-all duration-300" 
                      style={{ width: `${systemMetrics.memory_percent}%` }}
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">{t('overview.diskUsage')}</span>
                    <span className="font-mono text-sm">{systemMetrics.disk_percent.toFixed(1)}%</span>
                  </div>
                  <div className="h-2 bg-muted rounded-full overflow-hidden">
                    <div 
                      className="h-full bg-amber-500 transition-all duration-300" 
                      style={{ width: `${systemMetrics.disk_percent}%` }}
                    />
                  </div>
                </div>
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>{t('overview.loadAverage')}</span>
                  <span className="font-mono">
                    {systemMetrics.load_avg.map(l => l.toFixed(2)).join(' / ')}
                  </span>
                </div>
              </>
            ) : (
              <p className="text-muted-foreground">{tCommon('loading')}</p>
            )}
          </CardContent>
        </Card>
      </div>
      
      {/* Primary Model & Fallback Chain */}
      <div className="grid gap-4 lg:grid-cols-2">
        {/* Primary Model */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-green-500" />
              {t('overview.primaryModel')}
            </CardTitle>
            <CardDescription>{t('overview.currentlyActivePrimary')}</CardDescription>
          </CardHeader>
          <CardContent>
            {metrics?.primaryModel && metrics.primaryModel !== 'None' ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <code className="text-lg font-mono bg-muted px-2 py-1 rounded">{metrics.primaryModel}</code>
                  <Badge variant="success" className="gap-1">
                    <CheckCircle2 className="h-3 w-3" />
                    {t('states.ACTIVE')}
                  </Badge>
                </div>
                {probeResult && (
                  <>
                    <div className="grid grid-cols-2 gap-4 text-sm">
                      <div>
                        <span className="text-muted-foreground">{t('overview.latency')}</span>
                        <div className="font-mono">
                          {probeResult.model_latencies?.[metrics.primaryModel]?.toFixed(2) || tCommon('none')}s
                        </div>
                      </div>
                      <div>
                        <span className="text-muted-foreground">{t('overview.lastProbe')}</span>
                        <div className="font-mono">{formatRelativeTime(probeResult.checked_at_epoch)}</div>
                      </div>
                    </div>
                  </>
                )}
              </div>
            ) : (
              <div className="text-center py-8 text-muted-foreground">
                <XCircle className="h-12 w-12 mx-auto mb-4 opacity-50" />
                <p>{t('overview.noPrimaryModel')}</p>
                <Button onClick={() => {}} variant="outline" className="mt-4" disabled>
                  {t('overview.triggerProbe')}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
        
        {/* Fallback Chain */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Zap className="h-5 w-5" />
              {t('overview.fallbackChainTitle')}
            </CardTitle>
            <CardDescription>{t('overview.orderedFallbackModels')}</CardDescription>
          </CardHeader>
          <CardContent>
            {probeResult && probeResult.results.length > 0 ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>#</TableHead>
                    <TableHead>{t('overview.model')}</TableHead>
                    <TableHead>{t('overview.state')}</TableHead>
                    <TableHead>{t('overview.latency')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {probeResult.results
                    .filter(m => m.is_fallback)
                    .sort((a, b) => (a.fallback_index || 0) - (b.fallback_index || 0))
                    .map((model, idx) => (
                      <TableRow key={model.model_id}>
                        <TableCell className="font-mono text-sm">{model.fallback_index}</TableCell>
                        <TableCell>
                          <code className="text-sm bg-muted px-1.5 py-0.5 rounded">{model.model_id}</code>
                        </TableCell>
                        <TableCell>
                          <Badge variant="default" className={cn(getStateColor(model.state), 'gap-1')}>
                            <StateIcon state={model.state} />
                            {t(`states.${model.state}`) || model.state}
                          </Badge>
                        </TableCell>
                        <TableCell className="font-mono text-sm">
                          {probeResult.model_latencies?.[model.model_id]?.toFixed(2) || tCommon('none')}s
                        </TableCell>
                      </TableRow>
                    ))}
                  {probeResult.results.filter(m => m.is_fallback).length === 0 && (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center text-muted-foreground py-8">
                        {t('overview.noFallbackModels')}
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            ) : (
              <p className="text-muted-foreground">{t('overview.noProbeData')}</p>
            )}
          </CardContent>
        </Card>
      </div>
      
      {/* Recent Probe Info */}
      {probeResult && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Clock className="h-5 w-5" />
              {t('overview.lastProbeDetails')}
            </CardTitle>
            <CardDescription>
              {t('overview.probePerformed')} {formatRelativeTime(probeResult.checked_at_epoch)} {t('overview.at')} {formatTimestamp(probeResult.checked_at_epoch)}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
              <div>
                <span className="text-muted-foreground">{t('overview.probeMode')}</span>
                <div className="font-medium">{probeResult.probe_max_tokens === 512 ? t('overview.fullAllModels') : t('overview.primaryOnly')}</div>
              </div>
              <div>
                <span className="text-muted-foreground">{t('overview.maxTokens')}</span>
                <div className="font-mono">{probeResult.probe_max_tokens}</div>
              </div>
              <div>
                <span className="text-muted-foreground">{t('overview.apiKeysUsed')}</span>
                <div className="font-mono">{probeResult.api_key_count}</div>
              </div>
              <div>
                <span className="text-muted-foreground">{t('overview.baseUrl')}</span>
                <div className="font-mono text-xs truncate max-w-xs">{probeResult.base_url}</div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}