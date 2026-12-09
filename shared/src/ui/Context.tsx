import { createContext, useContext, type ReactNode } from 'react'
import type { Profile } from '../types'

export interface AppContextValue {
  platform: 'web' | 'extension'
  siteUrl: string
  userId: string
  profile: Profile | null
  /** Called after anything that changes which groups/apps the extension should track. */
  notify: () => void
  /** Extra content shown at the top of the groups list (the extension shows its tracker card here). */
  homeSlot?: ReactNode
}

export const AppContext = createContext<AppContextValue | null>(null)

export function useApp(): AppContextValue {
  const v = useContext(AppContext)
  if (!v) throw new Error('AppContext missing')
  return v
}
