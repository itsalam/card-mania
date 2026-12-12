/**
 * Card names from some sources arrive with the set name baked in ("Luka Doncic 2018 Panini Prizm
 * Basketball", set "2018 Panini Prizm Basketball"), so a row that shows the name over the set
 * reads the set twice. Until indexing strips it, take it off at render time.
 *
 * Removes the set name when it appears in the name as whole words (case and spacing ignored),
 * along with any separator left dangling ("Name - Set" → "Name"). Leaves the name alone when
 * that would empty it, or when there's no set name.
 */
export function displayCardTitle(
  name: string | null | undefined,
  setName: string | null | undefined
): string | undefined {
  if (!name) return name ?? undefined
  const set = setName?.trim()
  if (!set) return name

  const words = set.split(/\s+/).map(escapeRegExp)
  // Whole words only, so "Prizm" in a set doesn't eat "Prizmatic" in a name.
  const pattern = new RegExp(
    `(^|[\\s(\\[\\-–—|:,])${words.join('\\s+')}(?=$|[\\s)\\]\\-–—|:,#])`,
    'i'
  )
  const match = pattern.exec(name)
  if (!match) return name

  const start = match.index + match[1].length
  const end = start + match[0].length - match[1].length
  const stripped = (name.slice(0, start) + ' ' + name.slice(end))
    // A bracket pair the set sat in, now empty.
    .replace(/[([]\s*[)\]]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    // Separators left at either end ("Luka Doncic -", "- #280").
    .replace(/^[\s\-–—|:,]+|[\s\-–—|:,]+$/g, '')
    .trim()

  return stripped.length > 0 ? stripped : name
}

function escapeRegExp(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}
