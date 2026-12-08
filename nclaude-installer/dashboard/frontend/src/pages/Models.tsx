import { useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../components/ui/Card'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../components/ui/Table'
import { Input } from '../components/ui/Input'
import { Select } from '../components/ui/Select'
import { useModels } from '../hooks/useDashboard'
import { formatDuration, formatRelativeTime, getStateColor, cn } from '../lib/utils'
import {
  Search,
  Filter,
  RefreshCw,
  Play,
  Database,
  Zap,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Lock,
  ShieldOff,
  SearchX,
  WifiOff,
  HelpCircle,
  Archive,
  ExternalLink,
  ChevronDown,
  ChevronUp,
} from 'lucide-react'
import { useI18n } from '../i18n'

const StateIcon = ({ state }: { state: string }) => {
  const icons: Record<string, any> = {
    ACTIVE: CheckCircle2,
    EOL: Archive,
    AUTH_ERROR: Lock,
    FORBIDDEN: ShieldOff,
    RATE_LIMITED: AlertTriangle,
    NOT_FOUND: SearchX,
    NETWORK_ERROR: WifiOff,
    INCONCLUSIVE: HelpCircle,
    UNAVAILABLE: XCircle,
  }
  const Icon = icons[state] || XCircle
  return <Icon className="h-4 w-4" />
}

const stateOptions = [
  'ACTIVE', 'EOL', 'AUTH_ERROR', 'FORBIDDEN', 'RATE_LIMITED', 
  'NOT_FOUND', 'NETWORK_ERROR', 'INCONCLUSIVE', 'UNAVAILABLE'
] as const

export function Models() {
  const { t, tCommon } = useI18n()
  const { models, loading, error, refresh, triggerProbe } = useModels()
  const [search, setSearch] = useState('')
  const [stateFilter, setStateFilter] = useState<string>('all')
  const [sortConfig, setSortConfig] = useState<{ key: string; direction: 'asc' | 'desc' }>({ key: 'rank', direction: 'asc' })
  
  const filteredModels = models
    .filter(m => {
      if (search && !m.model_id.toLowerCase().includes(search.toLowerCase()) && 
          !m.legacy_id.toLowerCase().includes(search.toLowerCase())) {
        return false
      }
      if (stateFilter !== 'all' && m.state !== stateFilter) {
        return false
      }
      return true
    })
    .sort((a, b) => {
      const aVal = a[sortConfig.key as keyof typeof a]
      const bVal = b[sortConfig.key as keyof typeof b]
      if (aVal == null || bVal == null) return 0
      if (aVal < bVal) return sortConfig.direction === 'asc' ? -1 : 1
      if (aVal > bVal) return sortConfig.direction === 'asc' ? 1 : -1
      return 0
    })
  
  const handleSort = (key: string) => {
    setSortConfig(prev => ({
      key,
      direction: prev.key === key && prev.direction === 'asc' ? 'desc' : 'asc'
    }))
  }
  
  const SortIcon = ({ key }: { key: string }) => {
    if (sortConfig.key !== key) return <ChevronDown className="h-4 w-4 text-muted-foreground" />
    return sortConfig.direction === 'asc' 
      ? <ChevronUp className="h-4 w-4 text-primary" />
      : <ChevronDown className="h-4 w-4 text-primary" />
  }
  
  const handleProbe = async (mode: 'all' | 'primary') => {
    try {
      await triggerProbe(mode)
    } catch (err) {
      console.error('Probe failed:', err)
      alert(t('confirmDialogs.probeFailed', { error: err instanceof Error ? err.message : tCommon('error') }))
    }
  }
  
  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{t('models.title')}</h1>
          <p className="text-muted-foreground">
            {t('models.subtitle')}
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => handleProbe('primary')} disabled={loading}>
            <Play className="h-4 w-4 mr-2" />
            {t('models.probePrimary')}
          </Button>
          <Button variant="outline" onClick={() => handleProbe('all')} disabled={loading}>
            <Database className="h-4 w-4 mr-2" />
            {t('models.probeAll')}
          </Button>
          <Button variant="outline" onClick={refresh} disabled={loading}>
            <RefreshCw className="h-4 w-4" />
          </Button>
        </div>
      </div>
      
      {/* Filters */}
      <Card>
        <CardContent className="pt-6">
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder={t('models.searchModels')}
                value={search}
                onChange={e => setSearch(e.target.value)}
                className="pl-10"
              />
            </div>
            <Select
              value={stateFilter}
              onChange={e => setStateFilter(e.target.value)}
              className="w-full sm:w-48"
            >
              <option value="all">{t('models.allStates')}</option>
              {stateOptions.map(state => (
                <option key={state} value={state}>{t(`states.${state}`) || state}</option>
              ))}
            </Select>
          </div>
        </CardContent>
      </Card>
      
      {/* Models Table */}
      <Card>
        <CardHeader>
          <CardTitle>{t('models.modelRegistry')} ({filteredModels.length} {t('models.of')} {models.length})</CardTitle>
          <CardDescription>
            {loading ? tCommon('loading') : error ? `${tCommon('error')}: ${error}` : `${t('models.lastUpdated')}: ${new Date().toLocaleTimeString()}`}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="space-y-4">
              {[1, 2, 3, 4, 5].map(i => (
                <div key={i} className="h-12 animate-pulse bg-muted rounded" />
              ))}
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="cursor-pointer" onClick={() => handleSort('rank')}>
                    {t('overview.rank')} <SortIcon key="rank" />
                  </TableHead>
                  <TableHead className="cursor-pointer" onClick={() => handleSort('model_id')}>
                    {t('overview.model')} <SortIcon key="model_id" />
                  </TableHead>
                  <TableHead className="cursor-pointer" onClick={() => handleSort('state')}>
                    {t('overview.state')} <SortIcon key="state" />
                  </TableHead>
                  <TableHead className="cursor-pointer" onClick={() => handleSort('latency_seconds')}>
                    {t('overview.latency')} <SortIcon key="latency_seconds" />
                  </TableHead>
                  <TableHead>{t('overview.statusCode')}</TableHead>
                  <TableHead>{t('overview.keyIndex')}</TableHead>
                  <TableHead>{t('overview.role')}</TableHead>
                  <TableHead>{t('overview.reason')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredModels.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={9} className="text-center text-muted-foreground py-8">
                      {t('models.noModelsMatch')}
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredModels.map(model => (
                    <TableRow key={model.model_id}>
                      <TableCell className="font-mono text-sm font-medium">{model.rank}</TableCell>
                      <TableCell>
                        <div>
                          <code className="text-sm bg-muted px-1.5 py-0.5 rounded">{model.model_id}</code>
                          {model.legacy_id !== model.model_id && (
                            <div className="text-xs text-muted-foreground mt-1">
                              {t('models.legacy')}: {model.legacy_id}
                            </div>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant="default" className={cn(getStateColor(model.state), 'gap-1')}>
                          <StateIcon state={model.state} />
                          {t(`states.${model.state}`) || model.state}
                        </Badge>
                      </TableCell>
                      <TableCell className="font-mono text-sm">
                        {model.latency_seconds !== null 
                          ? model.latency_seconds.toFixed(3) + 's'
                          : '—'}
                      </TableCell>
                      <TableCell className="font-mono text-sm">
                        {model.status_code !== null ? model.status_code : '—'}
                      </TableCell>
                      <TableCell className="font-mono text-sm">
                        {model.key_index || '—'}
                      </TableCell>
                      <TableCell>
                        {model.is_primary && (
                          <Badge variant="success" className="gap-1">
                            <Zap className="h-3 w-3" />
                            {t('models.primary')}
                          </Badge>
                        )}
                        {model.is_fallback && (
                          <Badge variant="info" className="gap-1">
                            <Database className="h-3 w-3" />
                            {t('models.fallback')} {model.fallback_index}
                          </Badge>
                        )}
                        {!model.is_primary && !model.is_fallback && (
                          <Badge variant="default">{t('models.inactive')}</Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground max-w-md truncate">
                        {model.reason || '—'}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
      
      {/* Summary Stats */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">{t('models.activeModels')}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-green-600 dark:text-green-400">
              {models.filter(m => m.state === 'ACTIVE').length}
            </div>
            <p className="text-xs text-muted-foreground">{t('models.passingInferenceProbe')}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">{t('models.failedModels')}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-red-600 dark:text-red-400">
              {models.filter(m => m.state !== 'ACTIVE').length}
            </div>
            <p className="text-xs text-muted-foreground">{t('models.requiringAttention')}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">{t('models.totalLatency')}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">
              {models
                .filter(m => m.latency_seconds !== null)
                .reduce((sum, m) => sum + (m.latency_seconds || 0), 0)
                .toFixed(2)}s
            </div>
            <p className="text-xs text-muted-foreground">{t('models.combinedActiveLatency')}</p>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}