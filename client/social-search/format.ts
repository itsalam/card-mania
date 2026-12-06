/** Display name, else handle, else "Collector" — what to call someone in a result. */
export function resultName(p: { display_name?: string | null; username?: string | null }) {
  return p.display_name || p.username || 'Collector'
}
