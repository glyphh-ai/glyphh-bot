import type { CSSProperties } from 'react'

// The marks stay ink and white. A consistent accent surrounds each portrait.
const accents = ['#ff9fb9', '#78d6ff', '#b9a5ff', '#ffbf70', '#72e5bc']
const crew = ['juno', 'dex', 'rio', 'koda', 'mika']

export function identity(id: string): CSSProperties {
  const index = crew.indexOf(id)
  const fallback = Array.from(id).reduce((hash, c) => (31 * hash + c.charCodeAt(0)) >>> 0, 0)
  return { '--accent': accents[index < 0 ? fallback % accents.length : index] } as CSSProperties
}
