import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatBytes(bytes: number, decimals = 2) {
  if (bytes === 0) return '0 Bytes'
  const k = 1024
  const dm = decimals < 0 ? 0 : decimals
  const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB', 'PB', 'EB', 'ZB', 'YB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i]
}

export function formatDuration(seconds: number | null | undefined): string {
  if (!seconds || seconds < 0) return 'N/A'
  if (seconds < 60) return `${seconds.toFixed(1)}s`
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ${Math.floor(seconds % 60)}s`
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}m`
  return `${Math.floor(seconds / 86400)}d ${Math.floor((seconds % 86400) / 3600)}h`
}

export function formatTimestamp(epoch: number | null | undefined): string {
  if (!epoch) return 'Never'
  return new Date(epoch * 1000).toLocaleString()
}

export function formatRelativeTime(epoch: number | null | undefined): string {
  if (!epoch) return 'Never'
  const now = Date.now()
  const diff = now - epoch * 1000
  const seconds = Math.floor(diff / 1000)
  const minutes = Math.floor(seconds / 60)
  const hours = Math.floor(minutes / 60)
  const days = Math.floor(hours / 24)
  
  if (seconds < 60) return `${seconds}s ago`
  if (minutes < 60) return `${minutes}m ago`
  if (hours < 24) return `${hours}h ago`
  if (days < 30) return `${days}d ago`
  return new Date(epoch * 1000).toLocaleDateString()
}

export function getStateColor(state: string): string {
  const colors: Record<string, string> = {
    ACTIVE: 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400',
    EOL: 'bg-gray-100 text-gray-800 dark:bg-gray-900/30 dark:text-gray-400',
    AUTH_ERROR: 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400',
    FORBIDDEN: 'bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-400',
    RATE_LIMITED: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400',
    NOT_FOUND: 'bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-400',
    NETWORK_ERROR: 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400',
    INCONCLUSIVE: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400',
    UNAVAILABLE: 'bg-gray-100 text-gray-800 dark:bg-gray-900/30 dark:text-gray-400',
  }
  return colors[state] || 'bg-muted text-muted-foreground'
}

export function getStateIcon(state: string): string {
  const icons: Record<string, string> = {
    ACTIVE: 'check-circle-2',
    EOL: 'archive',
    AUTH_ERROR: 'lock',
    FORBIDDEN: 'shield-off',
    RATE_LIMITED: 'alert-triangle',
    NOT_FOUND: 'search-x',
    NETWORK_ERROR: 'wifi-off',
    INCONCLUSIVE: 'help-circle',
    UNAVAILABLE: 'circle',
  }
  return icons[state] || 'circle'
}

export function debounce<T extends (...args: any[]) => any>(
  func: T,
  wait: number
): (...args: Parameters<T>) => void {
  let timeout: NodeJS.Timeout | null = null
  return (...args: Parameters<T>) => {
    if (timeout) clearTimeout(timeout)
    timeout = setTimeout(() => func(...args), wait)
  }
}

export function throttle<T extends (...args: any[]) => any>(
  func: T,
  limit: number
): (...args: Parameters<T>) => void {
  let inThrottle = false
  return (...args: Parameters<T>) => {
    if (!inThrottle) {
      func(...args)
      inThrottle = true
      setTimeout(() => (inThrottle = false), limit)
    }
  }
}