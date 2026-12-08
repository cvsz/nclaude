import { useState, useEffect, useCallback, useRef } from 'react'
import { api, createWebSocket } from '../lib/api'
import type { DashboardData, ServiceStatus, LiteLLMHealth, ModelStatus, BackupInfo, ProbeHistoryItem, ConfigPreview } from '../types'

export function useDashboard() {
  const [data, setData] = useState<DashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const wsRef = useRef<WebSocket | null>(null)
  const reconnectTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  
  const fetchData = useCallback(async () => {
    try {
      const result = await api.getDashboard()
      setData(result)
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch dashboard data')
    } finally {
      setLoading(false)
    }
  }, [])
  
  const refresh = useCallback(() => {
    fetchData()
  }, [fetchData])
  
  // Initial fetch
  useEffect(() => {
    fetchData()
  }, [fetchData])
  
  // WebSocket connection
  useEffect(() => {
    const connect = () => {
      const ws = createWebSocket(
        (msg) => {
          if (msg.type === 'dashboard_update' && msg.data) {
            setData(msg.data)
          }
        },
        () => {
          // Reconnect after 5 seconds
          reconnectTimeoutRef.current = setTimeout(connect, 5000)
        }
      )
      wsRef.current = ws
    }
    
    connect()
    
    return () => {
      wsRef.current?.close()
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current)
      }
    }
  }, [])
  
  return {
    data,
    loading,
    error,
    refresh,
    serviceStatus: data?.service_status ?? null,
    litellmHealth: data?.litellm_health ?? null,
    probeResult: data?.probe_result ?? null,
    configPreview: data?.config_preview ?? null,
    backups: data?.backups ?? [],
    probeHistory: data?.probe_history ?? [],
    systemMetrics: data?.system_metrics ?? null,
  }
}

export function useServiceStatus() {
  const [status, setStatus] = useState<ServiceStatus | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  
  const fetchStatus = useCallback(async () => {
    try {
      const data = await api.getDashboard()
      setStatus(data.service_status ?? null)
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch service status')
    } finally {
      setLoading(false)
    }
  }, [])
  
  useEffect(() => {
    fetchStatus()
    const interval = setInterval(fetchStatus, 10000)
    return () => clearInterval(interval)
  }, [fetchStatus])
  
  return { status, loading, error, refresh: fetchStatus }
}

export function useModels() {
  const [models, setModels] = useState<ModelStatus[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  
  const fetchModels = useCallback(async () => {
    try {
      const data = await api.getModels()
      setModels(data)
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch models')
    } finally {
      setLoading(false)
    }
  }, [])
  
  useEffect(() => {
    fetchModels()
    const interval = setInterval(fetchModels, 30000)
    return () => clearInterval(interval)
  }, [fetchModels])
  
  const triggerProbe = useCallback(async (mode: 'all' | 'primary' = 'all') => {
    try {
      await api.triggerProbe(mode)
      await fetchModels()
    } catch (err) {
      throw err
    }
  }, [fetchModels])
  
  return { models, loading, error, refresh: fetchModels, triggerProbe }
}