import { afterAll, describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { tmpdir } from 'node:os'
import { discoverVoice, speakable, stt, tts, voiceStatus } from '../src/main/voice'
import { localVoices, voiceDefaults } from '../src/shared/voice'
import type { Settings } from '../src/shared/types'

const home = mkdtempSync(join(tmpdir(), 'glyphh-voice-'))
afterAll(() => rmSync(home, { recursive: true, force: true }))

function touch(path: string): void {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, '')
}

const settings = voiceDefaults as Settings
const missing = { library: '', model: '', python: '' }

describe('local speech', () => {
  it('strips code, links and control markers before synthesis', () => {
    expect(speakable('**Glyphh** [help](https://example.org)\n```secret```\nDONE')).toBe('glyph help')
    expect(speakable('a'.repeat(1800))).toHaveLength(1400)
  })

  it('fails locally when engines are missing, but allows silent replies', async () => {
    expect(discoverVoice(home)).toEqual(missing)
    expect(voiceStatus(missing)).toMatchObject({ canSpeak: false, canListen: false })
    await expect(tts(settings, missing, 'DONE', '')).resolves.toHaveLength(0)
    await expect(tts(settings, missing, 'Hello', '')).rejects.toThrow('eSpeak NG')
    await expect(stt(settings, missing, new Float32Array(100))).rejects.toThrow('faster-whisper')
  })

  it('requires local tokenizer, weights and voice data', () => {
    const cache = join(home, '.cache')
    const base = join(cache, 'uv/archive-v0')
    const python = join(base, 'env/bin/python')
    const library = join(base, 'pkg/espeakng_loader/libespeak-ng.dylib')
    const model = join(cache, 'huggingface/hub/models--Systran--faster-whisper-small.en/snapshots/test')
    touch(python)
    touch(join(base, 'env/lib/python3.12/site-packages/faster_whisper/__init__.py'))
    touch(library)
    touch(join(model, 'config.json'))
    touch(join(model, 'model.bin'))
    expect(discoverVoice(home)).toEqual({ ...missing, python })
    touch(join(model, 'tokenizer.json'))
    touch(join(dirname(library), 'espeak-ng-data/phondata'))
    expect(discoverVoice(home)).toEqual({ python, library, model })
  })
})

// Explicit opt-in so the ordinary unit suite never launches local executables.
it.runIf(process.env.GLYPHH_TEST_LOCAL_VOICE === '1')('synthesizes each voice and transcribes local audio', async () => {
  const paths = discoverVoice()
  const phrase = 'Welcome to the voice test. This is a clear example of speech recognition.'
  const clips = new Set<number>()
  for (const voice of localVoices) {
    const wav = Buffer.from(await tts(settings, paths, phrase, voice.id))
    expect(wav.toString('ascii', 0, 4)).toBe('RIFF')
    expect(wav.readUInt16LE(34)).toBe(16)
    clips.add(wav.length)
    if (voice.id !== settings.speechVoice) continue
    const step = wav.readUInt32LE(24) / 16000
    const pcm = new Float32Array(Math.floor((wav.length - 44) / (2 * step)))
    for (let i = 0; i < pcm.length; i++) pcm[i] = wav.readInt16LE(44 + 2 * Math.floor(i * step)) / 32768
    expect(await stt(settings, paths, pcm)).toMatch(/speech recognition/i)
  }
  expect(clips.size).toBeGreaterThan(3)
}, 90000)
