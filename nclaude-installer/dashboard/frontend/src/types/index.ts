export interface ModelStatus {
  model_id: string
  legacy_id: string
  rank: number
  state: 'ACTIVE' | 'EOL' | 'AUTH_ERROR' | 'FORBIDDEN' | 'RATE_LIMITED' | 'NOT_FOUND' | 'NETWORK_ERROR' | 'INCONCLUSIVE' | 'UNAVAILABLE'
  status_code: number | null
  latency_seconds: number | null
  reason: string | null
  key_index: string | null
  is_primary: boolean
  is_fallback: boolean
  fallback_index: number | null
}

export interface ProbeResult {
  schema_version: number
  checked_at_epoch: number
  base_url: string
  probe_max_tokens: number
  api_key_count: number
  results: ModelStatus[]
  active_model_ids: string[]
  model_latencies: Record<string, number> | null
}

export interface ServiceStatus {
  service_name: string
  active: boolean
  enabled: boolean
  status_text: string
  uptime_seconds: number | null
  memory_mb: number | null
  cpu_percent: number | null
  main_pid: number | null
  restarts: number
}

export interface LiteLLMHealth {
  healthy: boolean
  liveliness: boolean
  readiness: boolean
  response_time_ms: number | null
  version: string | null
  models_loaded: number | null
  error: string | null
}

export interface SystemMetrics {
  timestamp: number
  cpu_percent: number
  memory_percent: number
  disk_percent: number
  load_avg: number[]
}

export interface BackupInfo {
  name: string
  path: string
  timestamp: number
  size_mb: number
}

export interface ProbeHistoryItem {
  file: string
  timestamp: number
  active_count: number
  total_count: number
  latencies: Record<string, number>
}

export interface ConfigPreview {
  model_count: number
  router_settings: Record<string, any>
  general_settings: Record<string, any>
  models: Array<{
    name: string
    model: string
    api_base: string
  }>
}

export interface DashboardData {
  probe_result: ProbeResult | null
  service_status: ServiceStatus
  litellm_health: LiteLLMHealth
  system_metrics: SystemMetrics | null
  config_preview: ConfigPreview | null
  backups: BackupInfo[]
  probe_history: ProbeHistoryItem[]
}

export interface WSMessage {
  type: 'dashboard_update' | 'log' | 'alert'
  data: any
}