import { useState } from 'react'
import { cn } from '../../lib/utils'
import { Button } from '../ui/Button'
import { Badge } from '../ui/Badge'
import { Select } from '../ui/Select'
import {
  Sun,
  Moon,
  Bell,
  HelpCircle,
  User,
  LogOut,
  ChevronDown,
  Wifi,
  WifiOff,
  Database,
  Server,
  AlertTriangle,
  Globe,
} from 'lucide-react'
import type { ServiceStatus, LiteLLMHealth } from '../../types'
import { useI18n } from '../../i18n'

interface HeaderProps {
  serviceStatus: ServiceStatus
  litellmHealth: LiteLLMHealth
  onRefresh: () => void
}

export function Header({ serviceStatus, litellmHealth, onRefresh }: HeaderProps) {
  const [darkMode, setDarkMode] = useState(true)
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [userMenuOpen, setUserMenuOpen] = useState(false)
  const { t, tCommon, language, setLanguage } = useI18n()
  
  const getStatusBadge = () => {
    if (serviceStatus.active && litellmHealth.healthy) {
      return (
        <Badge variant="success" className="gap-1">
          <Wifi className="h-3 w-3" />
          {t('header.allSystemsOperational')}
        </Badge>
      )
    } else if (serviceStatus.active || litellmHealth.healthy) {
      return (
        <Badge variant="warning" className="gap-1">
          <AlertTriangle className="h-3 w-3" />
          {t('header.degradedPerformance')}
        </Badge>
      )
    } else {
      return (
        <Badge variant="error" className="gap-1">
          <WifiOff className="h-3 w-3" />
          {t('header.serviceUnavailable')}
        </Badge>
      )
    }
  }

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-4 border-b border-border bg-background/95 px-6 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="flex-1" />
      
      {/* Status Indicators */}
      <div className="flex items-center gap-4">
        <div className="hidden md:flex items-center gap-3">
          {getStatusBadge()}
        </div>
        
        {/* Refresh Button */}
        <Button
          variant="ghost"
          size="icon"
          onClick={onRefresh}
          className="relative"
          aria-label={t('header.refreshDashboard')}
        >
          <Database className="h-5 w-5" />
          <span className="absolute -top-1 -right-1 h-4 w-4 rounded-full bg-primary text-[10px] font-medium text-primary-foreground flex items-center justify-center">
            10s
          </span>
        </Button>
        
        {/* Language Selector */}
        <div className="relative">
          <Select
            value={language}
            onChange={(e) => setLanguage(e.target.value as 'en' | 'th')}
            className="w-32"
            aria-label={t('language.selectLanguage')}
          >
            <option value="en">{t('language.english')}</option>
            <option value="th">{t('language.thai')}</option>
          </Select>
        </div>
        
        {/* Theme Toggle */}
        <Button
          variant="ghost"
          size="icon"
          onClick={() => setDarkMode(!darkMode)}
          aria-label={darkMode ? t('header.switchToLightMode') : t('header.switchToDarkMode')}
        >
          {darkMode ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
        </Button>
        
        {/* Notifications */}
        <div className="relative">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setNotificationsOpen(!notificationsOpen)}
            aria-label={t('header.notifications')}
          >
            <Bell className="h-5 w-5" />
          </Button>
          
          {notificationsOpen && (
            <div className="absolute right-0 mt-2 w-80 rounded-lg border border-border bg-card p-4 shadow-lg animate-fade-in">
              <p className="text-sm text-muted-foreground">{t('header.noNewNotifications')}</p>
            </div>
          )}
        </div>
        
        {/* User Menu */}
        <div className="relative">
          <Button
            variant="ghost"
            className="gap-2"
            onClick={() => setUserMenuOpen(!userMenuOpen)}
          >
            <div className="h-8 w-8 rounded-full bg-primary/20 flex items-center justify-center">
              <User className="h-5 w-5 text-primary" />
            </div>
            <span className="hidden sm:block text-sm font-medium">{t('header.admin')}</span>
            <ChevronDown className="h-4 w-4" />
          </Button>
          
          {userMenuOpen && (
            <div className="absolute right-0 mt-2 w-48 rounded-lg border border-border bg-card p-2 shadow-lg animate-fade-in">
              <button className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-accent">
                <HelpCircle className="h-4 w-4" />
                {t('header.documentation')}
              </button>
              <button className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-accent">
                <LogOut className="h-4 w-4" />
                {t('header.signOut')}
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  )
}