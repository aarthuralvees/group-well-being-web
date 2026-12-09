export type GroupStatus = 'lobby' | 'active' | 'finished'

export interface GroupApp {
  package_name: string // a domain such as "instagram.com"
  label: string
}

export interface Group {
  id: string
  name: string
  owner_id: string
  invite_code: string
  status: GroupStatus
  period_type: 'week' | 'month'
  period_start: string
  period_end: string
  timezone: string
  daily_limit_minutes: number | null
  platform: 'android' | 'web'
  group_apps: GroupApp[]
}

export interface Profile {
  id: string
  display_name: string
  color: string
}

export interface LeaderRow {
  user_id: string
  display_name: string
  color: string
  role: 'owner' | 'member'
  total_seconds: number
  today_seconds: number
  current_streak: number
  best_streak: number
  tracking_status: 'ok' | 'revoked' | 'silent'
  rank: number
}

export interface BreakdownRow {
  package_name: string
  label: string
  seconds: number
}

export interface Message {
  id: string
  user_id: string
  body: string
  created_at: string
  profiles: { display_name: string; color: string } | null
}

export type EventType =
  | 'joined'
  | 'left'
  | 'started'
  | 'permission_revoked'
  | 'permission_restored'
  | 'tracking_silent'
  | 'streak_broken'
  | 'finished'

export interface GroupEvent {
  id: string
  user_id: string | null
  type: EventType
  created_at: string
  profiles: { display_name: string; color: string } | null
}
