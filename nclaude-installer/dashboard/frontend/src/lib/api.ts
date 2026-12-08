import type { 
  DashboardData, 
  ModelStatus, 
  BackupInfo, 
  ProbeHistoryItem, 
  ConfigPreview,
  ServiceStatus,
  LiteLLMHealth,
  SystemMetrics
} from '../types'

// Re-export types for consumers
export type { 
  DashboardData, 
  ModelStatus, 
  BackupInfo, 
  ProbeHistoryItem, 
  ConfigPreview,
  ServiceStatus,
  LiteLLMHealth,
  SystemMetrics
}

const API_BASE = '/api'

async function fetchJson<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${url}`, {
    headers: {
      'Content-Type': 'application/json',
      ...options?.headers,
    },
    ...options,
  })
  
  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: 'Unknown error' }))
    throw new Error(error.detail || `HTTP ${response.status}`)
  }
  
  return response.json()
}

export const api = {
  // Dashboard
  getDashboard: () => fetchJson<DashboardData>('/dashboard'),
  
  // Models
  getModels: () => fetchJson<ModelStatus[]>('/models'),
  getModel: (modelId: string) => fetchJson<ModelStatus>(`/models/${encodeURIComponent(modelId)}`),
  triggerProbe: (mode: 'all' | 'primary' = 'all', maxTokens = 512) => 
    fetchJson<{ success: boolean; output: string }>('/probe', {
      method: 'POST',
      body: JSON.stringify({ mode, max_tokens: maxTokens }),
    }),
  
  // Service
  controlService: (action: 'start' | 'stop' | 'restart' | 'reload' | 'enable' | 'disable') =>
    fetchJson<{ success: boolean; action: string; output: string }>(`/service/${action}`, {
      method: 'POST',
    }),
  getLogs: (lines = 100, since = '1 hour ago') =>
    fetchJson<{ logs: string[] }>(`/logs?lines=${lines}&since=${encodeURIComponent(since)}`),
  
  // Config
  getConfig: () => fetchJson<ConfigPreview>('/config'),
  getRawConfig: () => fetch(`${API_BASE}/config/raw`).then(r => r.text()),
  
  // Backups
  getBackups: () => fetchJson<BackupInfo[]>('/backups'),
  restoreBackup: (name: string) =>
    fetchJson<{ success: boolean; backup: string }>(`/backups/${encodeURIComponent(name)}/restore`, {
      method: 'POST',
    }),
  
  // History
  getHistory: (limit = 50) => fetchJson<ProbeHistoryItem[]>(`/history?limit=${limit}`),
}

export function createWebSocket(onMessage: (data: any) => void, onClose?: () => void) {
  const ws = new WebSocket(`${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}/ws`)
  
  ws.onopen = () => console.log('WebSocket connected')
  ws.onmessage = (event) => {
    try {
      const msg = JSON.parse(event.data)
      onMessage(msg)
    } catch (e) {
      console.error('Failed to parse WS message', e)
    }
  }
  ws.onclose = () => {
    console.log('WebSocket disconnected')
    onClose?.()
  }
  ws.onerror = (error) => console.error('WebSocket error', error)
  
  return ws
}