// Tracked "apps" on the web are domains. The package_name stored in group_apps is the
// primary domain; presets can match extra domains (e.g. X is also twitter.com).

export interface AppPreset {
  domain: string
  label: string
  aliases?: string[]
}

export const PRESETS: AppPreset[] = [
  { domain: 'instagram.com', label: 'Instagram' },
  { domain: 'tiktok.com', label: 'TikTok' },
  { domain: 'x.com', label: 'X', aliases: ['twitter.com'] },
  { domain: 'facebook.com', label: 'Facebook' },
  { domain: 'youtube.com', label: 'YouTube', aliases: ['youtu.be'] },
  { domain: 'reddit.com', label: 'Reddit' },
  { domain: 'snapchat.com', label: 'Snapchat' },
  { domain: 'twitch.tv', label: 'Twitch' },
  { domain: 'netflix.com', label: 'Netflix' },
  { domain: 'pinterest.com', label: 'Pinterest' },
]

export function hostsFor(domain: string): string[] {
  const preset = PRESETS.find((p) => p.domain === domain)
  return preset ? [preset.domain, ...(preset.aliases ?? [])] : [domain]
}

/** Cleans user input ("https://www.Foo.com/bar" -> "foo.com"). Returns null when invalid. */
export function normalizeDomain(input: string): string | null {
  let v = input.trim().toLowerCase()
  if (!v) return null
  v = v.replace(/^[a-z]+:\/\//, '').replace(/^www\./, '').split(/[/?#:]/)[0]
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(v) ? v : null
}

export function labelFor(domain: string): string {
  return PRESETS.find((p) => p.domain === domain)?.label ?? domain
}

/** Which tracked domain (package_name) does this hostname belong to, if any. */
export function matchApp(host: string, trackedDomains: string[]): string | null {
  for (const domain of trackedDomains) {
    if (hostsFor(domain).some((h) => host === h || host.endsWith('.' + h))) return domain
  }
  return null
}
