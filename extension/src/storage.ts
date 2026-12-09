import type { SupportedStorage } from '@supabase/supabase-js'

/** Lets supabase-js keep the session in chrome.storage.local, shared by the popup and the service worker. */
export const chromeStorage: SupportedStorage = {
  async getItem(key) {
    const r = await chrome.storage.local.get(key)
    return (r[key] as string | undefined) ?? null
  },
  async setItem(key, value) {
    await chrome.storage.local.set({ [key]: value })
  },
  async removeItem(key) {
    await chrome.storage.local.remove(key)
  },
}

export type Usage = Record<string, Record<string, number>> // date -> domain -> seconds

export interface TrackedGroup {
  id: string
  name: string
  status: 'lobby' | 'active' | 'finished'
  period_start: string
  period_end: string
  timezone: string
  group_apps: { package_name: string; label: string }[]
}

export interface ActiveSession {
  domain: string
  since: number
}
