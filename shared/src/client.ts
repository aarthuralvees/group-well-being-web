import { createClient, type SupabaseClient, type SupportedStorage } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const isConfigured = Boolean(url && key && !url.includes('xxxx'))

let client: SupabaseClient | null = null

export function initSupabase(opts: { storage?: SupportedStorage; autoRefreshToken?: boolean } = {}) {
  client = createClient(url!, key!, {
    auth: {
      storage: opts.storage,
      autoRefreshToken: opts.autoRefreshToken ?? true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  })
  return client
}

export function sb(): SupabaseClient {
  if (!client) throw new Error('Supabase client not initialised')
  return client
}
