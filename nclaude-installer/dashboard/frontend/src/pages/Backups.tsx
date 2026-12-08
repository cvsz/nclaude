import { useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../components/ui/Card'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../components/ui/Table'
import { api, type BackupInfo } from '../lib/api'
import { formatBytes, formatTimestamp, formatRelativeTime, cn } from '../lib/utils'
import {
  HardDrive,
  RotateCcw,
  Trash2,
  Download,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Clock,
  Package,
  Shield,
} from 'lucide-react'
import { useI18n } from '../i18n'

export function Backups() {
  const { t, tCommon } = useI18n()
  const [backups, setBackups] = useState<BackupInfo[]>([])
  const [loading, setLoading] = useState(true)
  const [restoring, setRestoring] = useState<string | null>(null)
  const [confirmRestore, setConfirmRestore] = useState<string | null>(null)
  
  const fetchBackups = async () => {
    setLoading(true)
    try {
      const data = await api.getBackups()
      setBackups(data)
    } catch (err) {
      console.error('Failed to fetch backups:', err)
    } finally {
      setLoading(false)
    }
  }
  
  const handleRestore = async (backupName: string) => {
    if (!confirm(t('confirmDialogs.restoreBackup', { name: backupName }))) {
      return
    }
    setRestoring(backupName)
    try {
      await api.restoreBackup(backupName)
      alert(tCommon('success') + '! ' + t('backups.serviceRestarted') || 'Backup restored successfully! Service has been restarted.')
      fetchBackups()
    } catch (err) {
      alert(`${tCommon('error')}: ${err instanceof Error ? err.message : tCommon('error')}`)
    } finally {
      setRestoring(null)
      setConfirmRestore(null)
    }
  }
  
  const handleConfirmRestore = (backupName: string) => {
    setConfirmRestore(backupName)
  }
  
  const handleCancelRestore = () => {
    setConfirmRestore(null)
  }
  
  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{t('backups.title')}</h1>
          <p className="text-muted-foreground">
            {t('backups.subtitle')}
          </p>
        </div>
        <Button onClick={fetchBackups} variant="outline" disabled={loading}>
          <RefreshCw className="h-4 w-4 mr-2" />
          {tCommon('refresh')}
        </Button>
      </div>
      
      {/* Stats */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">{t('backups.totalBackups')}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{backups.length}</div>
            <p className="text-xs text-muted-foreground">{t('backups.availableRestorePoints')}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">{t('backups.totalSize')}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">
              {formatBytes(backups.reduce((sum, b) => sum + b.size_mb * 1024 * 1024, 0))}
            </div>
            <p className="text-xs text-muted-foreground">{t('backups.diskSpaceUsed')}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">{t('backups.latestBackup')}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-lg font-bold">
              {backups[0] ? formatRelativeTime(backups[0].timestamp) : tCommon('none')}
            </div>
            <p className="text-xs text-muted-foreground">{t('backups.mostRecent')}</p>
          </CardContent>
        </Card>
      </div>
      
      {/* Backups Table */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <HardDrive className="h-5 w-5" />
            {t('backups.backupHistory')} ({backups.length})
          </CardTitle>
          <CardDescription>{t('backups.clickRestoreToRollback')}</CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="space-y-4">
              {[1, 2, 3, 4, 5].map(i => (
                <div key={i} className="h-12 animate-pulse bg-muted rounded" />
              ))}
            </div>
          ) : backups.length === 0 ? (
            <div className="text-center py-12">
              <Package className="h-12 w-12 text-muted-foreground mx-auto mb-4 opacity-50" />
              <h3 className="text-lg font-medium mb-2">{t('backups.noBackupsFound')}</h3>
              <p className="text-muted-foreground mb-4">
                {t('backups.backupsCreatedAutomatically')}
              </p>
              <p className="text-muted-foreground mb-4">
                {t('backups.runInstallerToCreateFirst')}
              </p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('backups.backupName')}</TableHead>
                  <TableHead>{t('backups.dateTime')}</TableHead>
                  <TableHead>{t('backups.relative')}</TableHead>
                  <TableHead>{t('backups.size')}</TableHead>
                  <TableHead>{t('backups.contents')}</TableHead>
                  <TableHead className="text-right">{t('backups.actions')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {backups.map(backup => (
                  <TableRow key={backup.name}>
                    <TableCell>
                      <code className="text-sm bg-muted px-1.5 py-0.5 rounded font-mono">
                        {backup.name}
                      </code>
                    </TableCell>
                    <TableCell className="font-mono text-sm">{formatTimestamp(backup.timestamp)}</TableCell>
                    <TableCell className="text-muted-foreground">{formatRelativeTime(backup.timestamp)}</TableCell>
                    <TableCell className="font-mono text-sm">{formatBytes(backup.size_mb * 1024 * 1024)}</TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        <Badge variant="default" className="text-xs">{t('backups.litellmConfig')}</Badge>
                        <Badge variant="default" className="text-xs">{t('backups.environment')}</Badge>
                        <Badge variant="default" className="text-xs">{t('backups.nclaudeService')}</Badge>
                        <Badge variant="default" className="text-xs">{t('backups.settingsJson')}</Badge>
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      {confirmRestore === backup.name ? (
                        <div className="flex items-center justify-end gap-2">
                          <Button variant="destructive" size="sm" onClick={() => handleRestore(backup.name)} disabled={restoring === backup.name}>
                            {restoring === backup.name ? (
                              <>
                                <RotateCcw className="h-4 w-4 mr-1 animate-spin" />
                                {t('backups.restoring')}
                              </>
                            ) : (
                              t('backups.confirmRestore')
                            )}
                          </Button>
                          <Button variant="ghost" size="sm" onClick={handleCancelRestore}>
                            {tCommon('cancel')}
                          </Button>
                        </div>
                      ) : (
                        <Button 
                          variant="outline" 
                          size="sm" 
                          onClick={() => handleConfirmRestore(backup.name)}
                          disabled={restoring !== null}
                          className="gap-1"
                        >
                          <RotateCcw className="h-4 w-4" />
                          {t('backups.restore')}
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
      
      {/* Restore Warning */}
      <Card className="border-destructive/50 bg-destructive/5">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-destructive">
            <AlertTriangle className="h-5 w-5" />
            {t('backups.restoreWarning')}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <div className="flex items-start gap-2 text-destructive/80">
            <Shield className="h-5 w-5 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-medium">{t('backups.restoreWill')}</p>
              <ul className="list-disc list-inside mt-1 space-y-1">
                <li>{t('backups.overwriteConfig')}</li>
                <li>{t('backups.restoreEnvVars')}</li>
                <li>{t('backups.restoreServiceFile')}</li>
                <li>{t('backups.restoreClaudeSettings')}</li>
                <li>{t('backups.restartService')}</li>
              </ul>
            </div>
          </div>
          <div className="flex items-start gap-2 text-amber-600 dark:text-amber-400">
            <Clock className="h-5 w-5 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-medium">{t('backups.currentStateLost')}</p>
              <ul className="list-disc list-inside mt-1 space-y-1">
                <li>{t('backups.modelsAddedSinceBackup')}</li>
                <li>{t('backups.currentProbeHistory')}</li>
                <li>{t('backups.uptimeCounterReset')}</li>
              </ul>
            </div>
          </div>
          <div className="flex items-start gap-2 text-green-600 dark:text-green-400">
            <CheckCircle2 className="h-5 w-5 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-medium">{t('backups.preserved')}</p>
              <ul className="list-disc list-inside mt-1 space-y-1">
                <li>{t('backups.probeHistoryFiles')}</li>
                <li>{t('backups.previousBackups')}</li>
                <li>{t('backups.nvidiaApiKeys')}</li>
              </ul>
            </div>
          </div>
        </CardContent>
      </Card>
      
      {/* Backup Location Info */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Package className="h-5 w-5" />
            {t('backups.backupStorage')}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <p className="text-muted-foreground">{t('backups.backupDirectory')}</p>
              <p className="font-mono text-xs truncate">~/.local/state/nclaude/backups/</p>
            </div>
            <div>
              <p className="text-muted-foreground">{t('backups.namingFormat')}</p>
              <p className="font-mono text-xs">{t('backups.utcFormat')}</p>
            </div>
          </div>
          <p className="text-muted-foreground">
            {t('backups.backupsRetainedIndefinitely')}
          </p>
        </CardContent>
      </Card>
    </div>
  )
}