import { useState, useEffect } from 'react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../components/ui/Card'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../components/ui/Table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/Tabs'
import { api, type ConfigPreview } from '../lib/api'
import { cn, formatBytes } from '../lib/utils'
import {
  Settings,
  Server,
  Database,
  FileText,
  Copy,
  Check,
  Download,
  RefreshCw,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  Search,
} from 'lucide-react'
import { useI18n } from '../i18n'

export function Config() {
  const { t, tCommon } = useI18n()
  const [config, setConfig] = useState<ConfigPreview | null>(null)
  const [rawConfig, setRawConfig] = useState<string>('')
  const [loading, setLoading] = useState(true)
  const [rawLoading, setRawLoading] = useState(false)
  const [copied, setCopied] = useState(false)
  const [activeTab, setActiveTab] = useState<'overview' | 'models' | 'router' | 'raw'>('overview')
  
  const fetchConfig = async () => {
    setLoading(true)
    try {
      const data = await api.getConfig()
      setConfig(data)
    } catch (err) {
      console.error('Failed to fetch config:', err)
    } finally {
      setLoading(false)
    }
  }
  
  const fetchRawConfig = async () => {
    setRawLoading(true)
    try {
      const data = await api.getRawConfig()
      setRawConfig(data)
    } catch (err) {
      console.error('Failed to fetch raw config:', err)
    } finally {
      setRawLoading(false)
    }
  }
  
  const copyToClipboard = async (text: string) => {
    await navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }
  
  useEffect(() => {
    fetchConfig()
  }, [])
  
  useEffect(() => {
    if (activeTab === 'raw') {
      fetchRawConfig()
    }
  }, [activeTab])
  
  if (loading) {
    return (
      <div className="space-y-6 animate-fade-in">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">{t('config.title')}</h1>
            <p className="text-muted-foreground">{t('config.subtitle')}</p>
          </div>
        </div>
        <div className="space-y-4">
          {[1, 2, 3].map(i => (
            <Card key={i}><CardContent className="h-32"><div className="animate-pulse bg-muted rounded h-full" /></CardContent></Card>
          ))}
        </div>
      </div>
    )
  }
  
  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{t('config.title')}</h1>
          <p className="text-muted-foreground">{t('config.subtitle')}</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={fetchConfig} disabled={loading}>
            <RefreshCw className="h-4 w-4 mr-2" />
            {tCommon('refresh')}
          </Button>
          <Button variant="outline" onClick={() => copyToClipboard(rawConfig || JSON.stringify(config, null, 2))} disabled={!config}>
            <Copy className="h-4 w-4 mr-2" />
            {copied ? tCommon('copied') : tCommon('copy')}
          </Button>
          <Button variant="outline" onClick={() => {
            const blob = new Blob([rawConfig || JSON.stringify(config, null, 2)], { type: 'application/yaml' })
            const url = URL.createObjectURL(blob)
            const a = document.createElement('a')
            a.href = url
            a.download = 'litellm-config.yaml'
            a.click()
            URL.revokeObjectURL(url)
          }} disabled={!config}>
            <Download className="h-4 w-4 mr-2" />
            {t('config.downloadYaml')}
          </Button>
        </div>
      </div>
      
      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={(value) => setActiveTab(value as 'overview' | 'models' | 'router' | 'raw')}>
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="overview"><Settings className="h-4 w-4 mr-2" />{t('config.overview')}</TabsTrigger>
          <TabsTrigger value="models"><Database className="h-4 w-4 mr-2" />{t('config.models')}</TabsTrigger>
          <TabsTrigger value="router"><Server className="h-4 w-4 mr-2" />{t('config.router')}</TabsTrigger>
          <TabsTrigger value="raw"><FileText className="h-4 w-4 mr-2" />{t('config.rawYaml')}</TabsTrigger>
        </TabsList>
        
        {/* Overview Tab */}
        <TabsContent value="overview" className="space-y-6">
          <div className="grid gap-4 md:grid-cols-4">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium">{t('config.totalModels')}</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold">{config?.model_count || 0}</div>
                <p className="text-xs text-muted-foreground">{t('config.deployedModels')}</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium">{t('config.primaryModel')}</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-lg font-bold text-primary truncate">
                  {config?.models.find(m => m.name === 'nclaude')?.model || tCommon('none')}
                </div>
                <p className="text-xs text-muted-foreground">{t('config.nclaudeAlias')}</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium">{t('config.fallbacks')}</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold">
                  {(config?.models.filter(m => m.name.startsWith('nclaude-fallback')).length || 0)}
                </div>
                <p className="text-xs text-muted-foreground">{t('config.configured')}</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium">{t('config.apiBase')}</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-lg font-bold truncate max-w-xs">
                  {config?.models[0]?.api_base || 'N/A'}
                </div>
                <p className="text-xs text-muted-foreground">{t('config.nimEndpoint')}</p>
              </CardContent>
            </Card>
          </div>
          
          {/* Router Settings */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Settings className="h-5 w-5" />
                {t('config.routerSettings')}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('config.setting')}</TableHead>
                    <TableHead>{t('config.value')}</TableHead>
                    <TableHead>{t('config.description')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {config?.router_settings && Object.entries(config.router_settings).map(([key, value]) => (
                    <TableRow key={key}>
                      <TableCell className="font-mono text-sm">{key}</TableCell>
                      <TableCell className="font-mono text-sm">{JSON.stringify(value)}</TableCell>
                      <TableCell className="text-muted-foreground text-sm">
                        {getRouterSettingDescription(key)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
          
          {/* General Settings */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Server className="h-5 w-5" />
                {t('config.generalSettings')}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('config.setting')}</TableHead>
                    <TableHead>{t('config.value')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {config?.general_settings && Object.entries(config.general_settings).map(([key, value]) => (
                    <TableRow key={key}>
                      <TableCell className="font-mono text-sm">{key}</TableCell>
                      <TableCell className="font-mono text-sm">
                        {key === 'master_key' ? '***REDACTED***' : JSON.stringify(value)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
        
        {/* Models Tab */}
        <TabsContent value="models" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>{t('config.modelDeployments')}</CardTitle>
              <CardDescription>{config?.model_count || 0} {t('config.deployedModels')}</CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('config.alias')}</TableHead>
                    <TableHead>{t('config.upstreamModel')}</TableHead>
                    <TableHead>{t('config.apiBase')}</TableHead>
                    <TableHead>{t('config.role')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {config?.models.map(model => (
                    <TableRow key={model.name}>
                      <TableCell>
                        <Badge variant={model.name === 'nclaude' ? 'success' : 'info'} className="gap-1">
                          {model.name === 'nclaude' && <ExternalLink className="h-3 w-3" />}
                          {model.name}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <code className="text-sm bg-muted px-1.5 py-0.5 rounded">{model.model}</code>
                      </TableCell>
                      <TableCell className="font-mono text-sm truncate max-w-md">{model.api_base}</TableCell>
                      <TableCell>
                        {model.name === 'nclaude' ? (
                          <Badge variant="success">{t('config.primary')}</Badge>
                        ) : model.name.startsWith('nclaude-fallback') ? (
                          <Badge variant="info">{t('config.fallback')}</Badge>
                        ) : (
                          <Badge variant="default">{t('config.custom')}</Badge>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
        
        {/* Router Tab */}
        <TabsContent value="router" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>{t('config.routerConfiguration')}</CardTitle>
              <CardDescription>{t('config.routerSettingsDescription')}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="grid gap-4 md:grid-cols-2">
                {config?.router_settings && Object.entries(config.router_settings).map(([key, value]) => (
                  <div key={key} className="p-4 rounded-lg bg-muted/50">
                    <p className="text-xs text-muted-foreground uppercase tracking-wider mb-1">{key}</p>
                    <p className="font-mono text-lg">{JSON.stringify(value)}</p>
                    <p className="text-xs text-muted-foreground mt-1">{getRouterSettingDescription(key)}</p>
                  </div>
                ))}
              </div>
              
              {/* Fallback Chain Visualization */}
              {config?.router_settings?.fallbacks && (
                <div>
                  <h4 className="font-medium mb-3">{t('config.fallbackChain')}</h4>
                  <div className="flex flex-wrap items-center gap-2">
                    {config.router_settings.fallbacks.flat().map((fallback: string, idx: number) => (
                      <div key={fallback} className="flex items-center gap-1">
                        <Badge variant={idx === 0 ? 'success' : 'info'} className="gap-1">
                          {fallback}
                        </Badge>
                        {idx < (config.router_settings.fallbacks.flat().length - 1) && (
                          <span className="text-muted-foreground">→</span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
        
        {/* Raw YAML Tab */}
        <TabsContent value="raw" className="space-y-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>{t('config.rawConfiguration')}</CardTitle>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => copyToClipboard(rawConfig)} disabled={rawLoading}>
                  <Copy className="h-4 w-4 mr-1" />
                  {copied ? tCommon('copied') : tCommon('copy')}
                </Button>
                <Button variant="outline" size="sm" onClick={fetchRawConfig} disabled={rawLoading}>
                  <RefreshCw className="h-4 w-4" />
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <div className="bg-dark-950 rounded p-4 max-h-[60vh] overflow-auto">
                <pre className="text-dark-100 text-sm font-mono whitespace-pre-wrap">
                  {rawConfig || (rawLoading ? tCommon('loading') : t('config.clickRefreshToLoad'))}
                </pre>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}

function getRouterSettingDescription(key: string): string {
  const descriptions: Record<string, string> = {
    num_retries: 'Number of retry attempts for failed requests',
    max_fallbacks: 'Maximum number of fallback models to try',
    cooldown_time: 'Seconds to wait before retrying a failed model',
    allowed_fails: 'Number of failures before marking model as unhealthy',
    fallbacks: 'Ordered fallback chain for each primary model',
  }
  return descriptions[key] || 'Router configuration parameter'
}