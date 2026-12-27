import type { Voice } from './types'

export interface VoicePaths {
  python: string
  model: string
  library: string
}

export const voiceDefaults = {
  speechVoice: 'en-us+f3',
  useBotVoices: true,
  speechRate: 160,
  speechPitch: 50,
  speechLanguage: 'en',
  micThreshold: 18,
  silenceMs: 1200
}

export const localVoices: Voice[] = [
  { id: 'en-us+f3', name: 'Avery', desc: 'US English · F3' },
  { id: 'en-us+m3', name: 'Blake', desc: 'US English · M3' },
  { id: 'en+f2', name: 'Rowan', desc: 'British English · F2' },
  { id: 'en+m2', name: 'Finley', desc: 'British English · M2' },
  { id: 'en-us+f5', name: 'Casey', desc: 'US English · F5' },
  { id: 'en-us+m5', name: 'Ellis', desc: 'US English · M5' },
  { id: 'en-gb-scotland', name: 'Skye', desc: 'Scottish English' },
  { id: 'en-us', name: 'US English', desc: 'Standard' },
  { id: 'en', name: 'British English', desc: 'Standard' }
]

export function localVoice(id: string): Voice | undefined {
  return localVoices.find(v => v.id === id)
}

// Keep the selected robot timbres. Vary cadence, baseline pitch and pitch excursion
// independently so changing the global speed doesn't flatten the differences.
const profiles: Record<string, [number, number, number]> = {
  'en-us+f3': [1.14, -4, 92], // Juno: bright, expressive
  'en-us+m3': [1.19, 14, 30], // Dex: brisk, clipped
  'en+f2': [0.87, -23, 43],   // Rio: deliberate, even
  'en+m2': [0.80, -25, 18],   // Koda: low, dry
  'en-us+f5': [0.90, 42, 24]  // Mika: high, steady
}

export function delivery(id: string, speed: number, pitch: number) {
  const [pace, offset, range] = profiles[id] ?? [1, 0, 50]
  return {
    rate: Math.max(80, Math.min(350, Math.round(speed * pace))),
    pitch: Math.max(0, Math.min(99, pitch + offset)),
    range
  }
}
