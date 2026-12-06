import type { TabType } from './providers'

/** The tab a profile opens on: the one asked for if the profile has it, else the storefront
 *  for sellers, else the first. */
export function openingTab(tabs: TabType[], initialTab?: TabType, current?: TabType): TabType {
  if (initialTab && tabs.includes(initialTab)) return initialTab
  if (tabs.includes('storefront')) return 'storefront'
  if (current && tabs.includes(current)) return current
  return tabs[0] ?? 'collections'
}
