import { useState, useEffect } from 'react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../components/ui/Card'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../components/ui/Table'
import { api, type ProbeHistoryItem } from '../lib/api'
import { formatTimestamp, formatRelativeTime, cn, getStateColor } from '../lib/utils'
import {
  History as HistoryIcon,
  Clock,
  Database,
  Zap,
  TrendingUp,
  Download,
  RefreshCw,
  Eye,
  BarChart2,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react'
import { 
  LineChart, 
  Line, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  Legend 
} from 'recharts'
import { useI18n } from '../i18n'

export function History() {
  const { t, tCommon } = useI18n()
  const [history, setHistory] = useState<ProbeHistoryItem[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedItem, setSelectedItem] = useState<ProbeHistoryItem | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailData, setDetailData] = useState<any>(null)
  
  const fetchHistory = async () => {
    setLoading(true)
    try {
      const data = await api.getHistory(100)
      setHistory(data)
    } catch (err) {
      console.error('Failed to fetch history:', err)
    } finally {
      setLoading(false)
    }
  }
  
  const fetchDetail = async (item: ProbeHistoryItem) => {
    setSelectedItem(item)
    setDetailLoading(true)
    try {
      // We'd need an API endpoint for this, for now just show summary
      setDetailData({
        ...item,
        active_models: item.active_count,
        total_models: item.total_count,
      })
    } catch (err) {
      console.error('Failed to fetch detail:', err)
    } finally {
      setDetailLoading(false)
    }
  }
  
  useEffect(() => {
    fetchHistory()
  }, [])
  
  // Prepare chart data
  const chartData = history
    .slice()
    .reverse()
    .map(item => ({
      time: new Date(item.timestamp * 1000).toLocaleTimeString(),
      timestamp: item.timestamp,
      active: item.active_count,
      total: item.total_count,
      avgLatency: item.latencies && Object.keys(item.latencies).length > 0
        ? Object.values(item.latencies).reduce((a, b) => a + b, 0) / Object.keys(item.latencies).length
        : 0,
    }))
  
  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{t('history.title')}</h1>
          <p className="text-muted-foreground">
            {t('history.subtitle')}
          </p>
        </div>
        <Button onClick={fetchHistory} variant="outline" disabled={loading}>
          <RefreshCw className="h-4 w-4 mr-2" />
          {tCommon('refresh')}
        </Button>
      </div>
      
      {/* Charts */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BarChart2 className="h-5 w-5" />
              {t('history.activeModelsOverTime')}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                  <XAxis 
                    dataKey="time" 
                    className="text-xs"
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis 
                    className="text-xs"
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip 
                    contentStyle={{ 
                      backgroundColor: 'hsl(var(--card))', 
                      border: '1px solid hsl(var(--border))',
                      borderRadius: '8px',
                    }}
                    labelFormatter={(time) => `${t('overview.probePerformed')} ${time}`}
                  />
                  <Legend />
                  <Line 
                    type="monotone" 
                    dataKey="active" 
                    stroke="hsl(var(--primary))" 
                    strokeWidth={2}
                    dot={{ r: 4 }}
                    activeDot={{ r: 6 }}
                    name={t('history.activeModelsOverTime')}
                  />
                  <Line 
                    type="monotone" 
                    dataKey="total" 
                    stroke="hsl(var(--muted-foreground))" 
                    strokeWidth={2}
                    strokeDasharray="5 5"
                    dot={{ r: 4 }}
                    name={t('history.totalProbed')}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
        
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <TrendingUp className="h-5 w-5" />
              {t('history.averageLatencyTrend')}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                  <XAxis 
                    dataKey="time" 
                    className="text-xs"
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis 
                    className="text-xs"
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip 
                    contentStyle={{ 
                      backgroundColor: 'hsl(var(--card))', 
                      border: '1px solid hsl(var(--border))',
                      borderRadius: '8px',
                    }}
                    labelFormatter={(time) => `${t('overview.probePerformed')} ${time}`}
                    formatter={(value: number) => [`${value.toFixed(3)}s`, t('overview.avgLatency')]}
                  />
                  <Legend />
                  <Line 
                    type="monotone" 
                    dataKey="avgLatency" 
                    stroke="hsl(var(--destructive))" 
                    strokeWidth={2}
                    dot={{ r: 4 }}
                    activeDot={{ r: 6 }}
                    name={t('history.avgLatencyLabel')}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
          </Card>
      </div>
      
      {/* History Table */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <HistoryIcon className="h-5 w-5" />
            {t('history.probeHistory')} ({history.length} {t('history.records')})
          </CardTitle>
          <CardDescription>{t('history.clickRowForDetails')}</CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="space-y-4">
              {[1, 2, 3, 4, 5].map(i => (
                <div key={i} className="h-12 animate-pulse bg-muted rounded" />
              ))}
            </div>
          ) : history.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              <HistoryIcon className="h-12 w-12 mx-auto mb-4 opacity-50" />
              <p>{t('history.noProbeHistory')}</p>
              <Button variant="outline" className="mt-4" onClick={fetchHistory}>
                <RefreshCw className="h-4 w-4 mr-2" />
                {t('history.checkAgain')}
              </Button>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('history.dateTime')}</TableHead>
                  <TableHead>{t('history.relative')}</TableHead>
                  <TableHead>{t('history.activeTotal')}</TableHead>
                  <TableHead>{t('history.successRate')}</TableHead>
                  <TableHead>{t('history.avgLatency')}</TableHead>
                  <TableHead>{t('history.models')}</TableHead>
                  <TableHead className="text-right">{t('history.actions')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {history.map((item, idx) => (
                  <TableRow 
                    key={item.file} 
                    onClick={() => fetchDetail(item)}
                    className={cn('cursor-pointer', selectedItem?.file === item.file && 'bg-primary/10')}
                  >
                    <TableCell className="font-mono text-sm">{formatTimestamp(item.timestamp)}</TableCell>
                    <TableCell className="text-muted-foreground">{formatRelativeTime(item.timestamp)}</TableCell>
                    <TableCell>
                      <span className="font-mono">{item.active_count} / {item.total_count}</span>
                    </TableCell>
                    <TableCell>
                      <Badge variant={item.active_count === item.total_count ? 'success' : item.active_count > 0 ? 'warning' : 'error'}>
                        {item.total_count > 0 ? Math.round((item.active_count / item.total_count) * 100) : 0}%
                      </Badge>
                    </TableCell>
                    <TableCell className="font-mono text-sm">
                      {item.latencies && Object.keys(item.latencies).length > 0
                        ? (Object.values(item.latencies).reduce((a, b) => a + b, 0) / Object.keys(item.latencies).length).toFixed(3) + 's'
                        : '—'}
                    </TableCell>
                    <TableCell className="max-w-xs">
                      <div className="flex flex-wrap gap-1">
                        {item.latencies && Object.entries(item.latencies)
                          .sort(([,a], [,b]) => a - b)
                          .slice(0, 3)
                          .map(([model, latency]) => (
                            <Badge key={model} variant="default" className="text-xs px-1.5 py-0.5">
                              {model.split('/').pop()}: {latency.toFixed(2)}s
                            </Badge>
                          ))}
                        {item.latencies && Object.keys(item.latencies).length > 3 && (
                          <Badge variant="default" className="text-xs px-1.5 py-0.5">
                            +{Object.keys(item.latencies).length - 3} more
                          </Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button variant="ghost" size="icon" onClick={e => { e.stopPropagation(); fetchDetail(item); }}>
                        <Eye className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
      
      {/* Detail Modal/Drawer */}
      {selectedItem && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 animate-fade-in">
          <div className="w-full max-w-3xl max-h-[80vh] bg-card rounded-t-2xl sm:rounded-xl shadow-xl animate-slide-up overflow-hidden">
            <div className="flex items-center justify-between p-4 border-b border-border">
              <div>
                <h3 className="font-semibold">{t('history.probeDetails')}</h3>
                <p className="text-sm text-muted-foreground">
                  {formatTimestamp(selectedItem.timestamp)} · {formatRelativeTime(selectedItem.timestamp)}
                </p>
              </div>
              <Button variant="ghost" size="icon" onClick={() => setSelectedItem(null)}>
                <ChevronLeft className="h-5 w-5" />
              </Button>
            </div>
            
            <div className="p-4 overflow-y-auto max-h-[60vh]">
              {detailLoading ? (
                <div className="flex items-center justify-center h-32">
                  <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                </div>
              ) : detailData ? (
                <div className="space-y-6">
                  {/* Summary */}
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <div className="p-3 rounded-lg bg-muted/50">
                      <p className="text-xs text-muted-foreground uppercase tracking-wider">{t('history.active')}</p>
                      <p className="font-mono text-2xl font-medium text-green-600 dark:text-green-400">
                        {detailData.active_models}
                      </p>
                    </div>
                    <div className="p-3 rounded-lg bg-muted/50">
                      <p className="text-xs text-muted-foreground uppercase tracking-wider">{t('history.total')}</p>
                      <p className="font-mono text-2xl font-medium">{detailData.total_models}</p>
                    </div>
                    <div className="p-3 rounded-lg bg-muted/50">
                      <p className="text-xs text-muted-foreground uppercase tracking-wider">{t('history.successRateLabel')}</p>
                      <p className="font-mono text-2xl font-medium">
                        {detailData.total_models > 0 
                          ? Math.round((detailData.active_models / detailData.total_models) * 100) + '%' 
                          : '0%'}
                      </p>
                    </div>
                    <div className="p-3 rounded-lg bg-muted/50">
                      <p className="text-xs text-muted-foreground uppercase tracking-wider">{t('history.avgLatencyLabel')}</p>
                      <p className="font-mono text-2xl font-medium">
                        {selectedItem.latencies && Object.keys(selectedItem.latencies).length > 0
                          ? (Object.values(selectedItem.latencies).reduce((a, b) => a + b, 0) / Object.keys(selectedItem.latencies).length).toFixed(3) + 's'
                          : '—'}
                      </p>
                    </div>
                  </div>
                  
                  {/* Latency Breakdown */}
                  {selectedItem.latencies && Object.keys(selectedItem.latencies).length > 0 && (
                    <div>
                      <h4 className="font-medium mb-3">{t('history.modelLatencies')}</h4>
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>{t('overview.model')}</TableHead>
                            <TableHead className="text-right">{t('overview.latency')}</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {Object.entries(selectedItem.latencies)
                            .sort(([,a], [,b]) => a - b)
                            .map(([model, latency]) => (
                              <TableRow key={model}>
                                <TableCell>
                                  <code className="text-sm bg-muted px-1.5 py-0.5 rounded">{model}</code>
                                </TableCell>
                                <TableCell className="font-mono text-right">
                                  {latency.toFixed(3)}s
                                </TableCell>
                              </TableRow>
                            ))}
                        </TableBody>
                      </Table>
                    </div>
                  )}
                  
                  {/* Raw Data */}
                  <details className="border-t border-border pt-4">
                    <summary className="cursor-pointer font-medium text-sm">{t('history.rawJsonData')}</summary>
                    <pre className="mt-2 p-3 bg-muted rounded text-xs overflow-auto max-h-64">
                      {JSON.stringify(selectedItem, null, 2)}
                    </pre>
                  </details>
                </div>
              ) : (
                <p className="text-center text-muted-foreground py-8">{tCommon('error')}: Failed to load details</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}