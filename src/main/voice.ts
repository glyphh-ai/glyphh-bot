import { execFile } from 'node:child_process'
import { existsSync, readdirSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import type { Settings } from '../shared/types'
import { delivery, localVoice, voiceDefaults, type VoicePaths } from '../shared/voice'
import speech from './speech.py?raw'

function folders(path: string): string[] {
  try {
    return readdirSync(path, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => join(path, d.name))
  } catch {
    return []
  }
}

function file(path: string): boolean {
  try {
    return !!path && !!statSync(path, { throwIfNoEntry: false })?.isFile()
  } catch {
    return false
  }
}

function modelReady(path: string): boolean {
  return !!path && ['model.bin', 'config.json', 'tokenizer.json'].every(name => file(join(path, name)))
}

function libraryReady(path: string): boolean {
  return file(path) && file(join(dirname(path), 'espeak-ng-data', 'phondata'))
}

// Only inspect local files. Never invoke a package manager or resolve a model by remote ID.
export function discoverVoice(home = homedir()): VoicePaths {
  const cache = join(home, '.cache')
  const archives = folders(join(cache, 'uv', 'archive-v0'))
  const environments = [join(home, '.venv'), ...folders(join(cache, 'uv', 'environments-v2')), ...archives]
  const sites = environments.filter(dir => file(join(dir, 'bin', 'python'))).flatMap(dir =>
    folders(join(dir, 'lib')).map(lib => ({ python: join(dir, 'bin', 'python'), site: join(lib, 'site-packages') })))
  const python = sites.find(({ site }) => file(join(site, 'faster_whisper', '__init__.py')))?.python ?? ''
  const library = [...sites.map(s => s.site), ...archives].map(dir =>
    join(dir, 'espeakng_loader', 'libespeak-ng.dylib')).find(libraryReady) ?? ''
  const model = folders(join(cache, 'huggingface', 'hub', 'models--Systran--faster-whisper-small.en', 'snapshots'))
    .find(modelReady) ?? ''
  return { python, library, model }
}

let detected: VoicePaths | undefined
export function voiceStatus(overrides: Partial<VoicePaths> = {}, rescan = false) {
  if (!detected || rescan) detected = discoverVoice()
  const paths = { ...detected, ...overrides }
  return {
    paths,
    canListen: file(paths.python) && modelReady(paths.model),
    canSpeak: (file(paths.python) || existsSync('/usr/bin/python3')) && libraryReady(paths.library)
  }
}

function run(python: string, args: string[], input: string | Uint8Array): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const child = execFile(python, ['-IB', '-c', speech, ...args], {
      encoding: 'buffer', timeout: 90000, maxBuffer: 24 * 1024 * 1024,
      env: { HOME: homedir(), PATH: '/usr/bin:/bin', HF_HUB_OFFLINE: '1', HF_HUB_DISABLE_TELEMETRY: '1' }
    }, (err, stdout, stderr) => {
      if (!err) return resolve(stdout)
      const detail = stderr.toString().trim().split('\n').pop()?.slice(0, 180)
      reject(new Error(err.killed ? 'Local speech timed out.' : `Check Voice in Settings. ${detail || 'Could not start Python.'}`))
    })
    child.stdin?.on('error', () => {}) // Process errors are reported by the callback.
    child.stdin?.end(input)
  })
}

/** Text a voice should say: no markdown, and "Glyphh" said as "glyph". */
export function speakable(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/https?:\/\/\S+/g, 'a link')
    .replace(/[*_#>|]/g, '')
    .replace(/^\s*DONE\s*$/gim, '')
    .replace(/glyphh/gi, 'glyph')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 1400)
}

export async function tts(settings: Settings, paths: VoicePaths, text: string, voiceId: string): Promise<Uint8Array> {
  const say = speakable(text)
  if (!say) return new Uint8Array()
  if (!libraryReady(paths.library)) throw new Error('Select an eSpeak NG library and data in Voice settings.')
  const voice = localVoice(voiceId)?.id ?? localVoice(settings.speechVoice)?.id ?? voiceDefaults.speechVoice
  const { rate, pitch, range } = delivery(voice, settings.speechRate, settings.speechPitch)
  return run(file(paths.python) ? paths.python : '/usr/bin/python3',
    ['tts', paths.library, voice, String(rate), String(pitch), String(range)], say)
}

export async function stt(settings: Settings, paths: VoicePaths, samples: Float32Array): Promise<string> {
  if (!file(paths.python) || !modelReady(paths.model)) throw new Error('Select faster-whisper and a local model in Voice settings.')
  if (!(samples instanceof Float32Array) || samples.length > 16000 * 48) throw new Error('Invalid microphone clip.')
  if (!samples.length) return ''
  const result = await run(paths.python, ['stt', paths.model, settings.speechLanguage],
    new Uint8Array(samples.buffer, samples.byteOffset, samples.byteLength))
  return result.toString('utf8').trim()
}
