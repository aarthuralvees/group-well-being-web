import { sb } from './client'
import type { BreakdownRow, Group, GroupEvent, LeaderRow, Message, Profile } from './types'

function fail(error: { message: string } | null): asserts error is null {
  if (error) throw new Error(error.message)
}

const GROUP_COLUMNS = '*, group_apps(package_name, label)'

export interface NewGroupInput {
  name: string
  period_type: 'week' | 'month'
  period_start: string
  timezone: string
  daily_limit_minutes: number | null
  apps: { package_name: string; label: string }[]
}

export const api = {
  async signIn(email: string, password: string) {
    const { error } = await sb().auth.signInWithPassword({ email, password })
    fail(error)
  },

  async signUp(email: string, password: string, displayName: string, color: string) {
    const { data, error } = await sb().auth.signUp({
      email,
      password,
      options: { data: { display_name: displayName, color } },
    })
    fail(error)
    if (!data.session) {
      throw new Error('Email confirmation is on. Turn it off in Supabase: Authentication > Providers > Email.')
    }
  },

  async signOut() {
    await sb().auth.signOut()
  },

  async profile(userId: string): Promise<Profile | null> {
    const { data } = await sb().from('profiles').select('id, display_name, color').eq('id', userId).maybeSingle()
    return data as Profile | null
  },

  async listGroups(): Promise<Group[]> {
    const { data, error } = await sb()
      .from('groups')
      .select(GROUP_COLUMNS)
      .eq('platform', 'web')
      .order('created_at', { ascending: false })
    fail(error)
    return (data ?? []) as Group[]
  },

  async getGroup(id: string): Promise<Group> {
    const { data, error } = await sb().from('groups').select(GROUP_COLUMNS).eq('id', id).single()
    fail(error)
    return data as Group
  },

  async createGroup(input: NewGroupInput): Promise<string> {
    const { data, error } = await sb().rpc('create_web_group', { p_config: input })
    fail(error)
    return data as string
  },

  async joinGroup(code: string): Promise<string> {
    const { data, error } = await sb().rpc('join_group', { p_invite_code: code })
    fail(error)
    return data as string
  },

  async startGroup(id: string) {
    const { error } = await sb().rpc('start_group', { p_group: id })
    fail(error)
  },

  async leaveGroup(id: string) {
    const { error } = await sb().rpc('leave_group', { p_group: id })
    fail(error)
  },

  async deleteGroup(id: string) {
    const { error } = await sb().from('groups').delete().eq('id', id)
    fail(error)
  },

  async leaderboard(id: string): Promise<LeaderRow[]> {
    const { data, error } = await sb().rpc('get_leaderboard', { p_group: id })
    fail(error)
    return (data ?? []) as LeaderRow[]
  },

  async breakdown(groupId: string, userId: string): Promise<BreakdownRow[]> {
    const { data, error } = await sb().rpc('get_member_breakdown', { p_group: groupId, p_user: userId })
    fail(error)
    return (data ?? []) as BreakdownRow[]
  },

  async messages(groupId: string): Promise<Message[]> {
    const { data, error } = await sb()
      .from('messages')
      .select('id, user_id, body, created_at, profiles(display_name, color)')
      .eq('group_id', groupId)
      .order('created_at', { ascending: false })
      .limit(200)
    fail(error)
    return ((data ?? []) as unknown as Message[]).reverse()
  },

  async sendMessage(groupId: string, userId: string, body: string) {
    const { error } = await sb().from('messages').insert({ group_id: groupId, user_id: userId, body })
    fail(error)
  },

  async events(groupId: string): Promise<GroupEvent[]> {
    const { data, error } = await sb()
      .from('events')
      .select('id, user_id, type, created_at, profiles(display_name, color)')
      .eq('group_id', groupId)
      .order('created_at', { ascending: false })
      .limit(50)
    fail(error)
    return (data ?? []) as unknown as GroupEvent[]
  },

  /** Calls `onChange` (debounced) whenever anything in the group changes. Returns an unsubscribe fn. */
  subscribe(groupId: string, onChange: () => void): () => void {
    let timer: ReturnType<typeof setTimeout> | undefined
    const fire = () => {
      clearTimeout(timer)
      timer = setTimeout(onChange, 400)
    }
    const channel = sb().channel(`group-${groupId}-${Math.random().toString(36).slice(2)}`)
    for (const table of ['groups', 'group_members', 'daily_usage', 'messages', 'events']) {
      channel.on(
        'postgres_changes',
        { event: '*', schema: 'public', table, filter: table === 'groups' ? `id=eq.${groupId}` : `group_id=eq.${groupId}` },
        fire,
      )
    }
    channel.subscribe()
    return () => {
      clearTimeout(timer)
      void sb().removeChannel(channel)
    }
  },
}

export function errMsg(e: unknown): string {
  return e instanceof Error ? e.message : String(e)
}
