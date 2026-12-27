import { beforeEach, expect, it, vi } from 'vitest'
import { send, stop } from '../src/renderer/src/engine'
import { speak } from '../src/renderer/src/voice'
import { delivery, localVoices } from '../src/shared/voice'
import { identity } from '../src/renderer/src/identity'

const { state, api } = vi.hoisted(() => ({
  state: {
    settings: { provider: 'codex', swarm: false, codexWrite: true, rounds: 2, useBotVoices: true, voice: { canSpeak: true } },
    bots: ['juno', 'dex'].map(id => ({ id, inCrew: true, look: { head: 0, eye: 0, tail: 0, extra: 'none', accessory: 'none' } })),
    busy: { crew: false }, msgs: {}, status: {}, speaker: null, checking: false
  },
  api: {
    agent: { check: vi.fn(), run: vi.fn(), stop: vi.fn() },
    voice: { tts: vi.fn() },
    git: { beginTurn: vi.fn(), cancelTurn: vi.fn(), endTurn: vi.fn() }
  }
}))
vi.mock('../src/renderer/src/store', () => ({
  get: () => state, api, uid: () => 'run', why: String, toast: vi.fn(),
  set: (patch: unknown) => Object.assign(state, typeof patch === 'function' ? patch(state) : patch),
  addMsg: () => ({ id: 'latest' }), setStatus: vi.fn(), refreshFiles: vi.fn(), patchMsg: vi.fn()
}))
vi.mock('../src/renderer/src/catArt', () => ({ PART_NAMES: { head: ['a'], eye: ['b'], tail: ['c'] } }))

const tracks: Track[] = []
class Track {
  constructor() { tracks.push(this) }
  onplaying = () => {}
  onended = () => {}
  pause = vi.fn()
  play = async () => {}
}
beforeEach(() => {
  vi.resetAllMocks()
  state.settings.swarm = false
  tracks.length = 0
  vi.stubGlobal('Audio', Track)
  vi.stubGlobal('document', { documentElement: { style: { setProperty: vi.fn() } } })
  api.agent.run.mockResolvedValue({ text: 'next' })
  api.voice.tts.mockResolvedValue(new Uint8Array([1]))
})

it('assigns distinct default accents and speech profiles', () => {
  expect(new Set(['juno','dex','rio','koda','mika'].map(id => JSON.stringify(identity(id)))).size).toBe(5)
  const profiles = localVoices.slice(0, 5).map(v => delivery(v.id, 160, 50))
  expect(new Set(profiles.map(p => p.pitch)).size).toBe(5)
  expect(new Set(profiles.map(p => p.rate)).size).toBe(5)
})

it('lights only playing audio, serializes speakers and ignores stale events', async () => {
  await send('task', 'crew')
  await vi.waitFor(() => expect(tracks).toHaveLength(1))
  expect(state.speaker).toBeNull()
  tracks[0].onplaying()
  expect(state.speaker).toEqual({ room: 'crew', botId: 'juno', msgId: 'latest' })
  expect(await send('competing', 'dex')).toBe(false)
  await speak('preview', '', true)
  expect(tracks).toHaveLength(1)
  tracks[0].onended()
  await vi.waitFor(() => expect(tracks).toHaveLength(2))
  tracks[1].onplaying()
  tracks[0].onplaying()
  expect(state.speaker).toMatchObject({ botId: 'dex' })
  stop()
  expect(tracks[1].pause).toHaveBeenCalled()
  expect(state.speaker).toBeNull()
  await vi.waitFor(() => expect(state.busy.crew).toBe(false))
})

it('stops a speaking Crew before the next bot can run', async () => {
  await send('task', 'crew')
  await vi.waitFor(() => expect(tracks).toHaveLength(1))
  tracks[0].onplaying()
  stop()
  tracks[0].onended()
  await vi.waitFor(() => expect(state.busy.crew).toBe(false))
  expect(api.agent.run).toHaveBeenCalledTimes(1)
  expect(tracks[0].pause).toHaveBeenCalled()
  expect(state.speaker).toBeNull()
})

it('never plays a late synthesis result after interruption', async () => {
  let resolve!: (audio: Uint8Array) => void
  api.voice.tts.mockReturnValue(new Promise(r => { resolve = r }))
  await send('task', 'crew')
  await vi.waitFor(() => expect(api.voice.tts).toHaveBeenCalled())
  stop()
  await vi.waitFor(() => expect(state.busy.crew).toBe(false))
  resolve(new Uint8Array([1]))
  await Promise.resolve()
  expect(tracks).toHaveLength(0)
  expect(api.agent.run).toHaveBeenCalledTimes(1)
})

it('ignores an access check that finishes after Stop', async () => {
  let finish!: () => void
  api.agent.check.mockReturnValue(new Promise<void>(r => { finish = r }))
  const task = send('task', 'crew')
  stop()
  finish()
  expect(await task).toBe(false)
  expect(api.agent.run).not.toHaveBeenCalled()
  expect(api.agent.stop).toHaveBeenCalledWith('access-check')
})

it('restores the branch when stopped while opening a turn', async () => {
  state.settings.swarm = true
  let finish!: (value: { base: string }) => void
  api.git.beginTurn.mockReturnValue(new Promise(r => { finish = r }))
  api.git.cancelTurn.mockResolvedValue(undefined)
  await send('task', 'crew')
  stop()
  finish({ base: 'main' })
  await vi.waitFor(() => expect(state.busy.crew).toBe(false))
  expect(api.git.cancelTurn).toHaveBeenCalledTimes(1)
  expect(api.agent.run).not.toHaveBeenCalled()
})

it('aborts the agent and skips publication even if success arrives late', async () => {
  state.settings.swarm = true
  api.git.beginTurn.mockResolvedValue({ base: 'main' })
  let finish!: (value: { text: string }) => void
  api.agent.run.mockReturnValue(new Promise(r => { finish = r }))
  await send('task', 'crew')
  await vi.waitFor(() => expect(api.agent.run).toHaveBeenCalled())
  stop()
  expect(api.agent.stop).toHaveBeenCalledWith('run')
  finish({ text: 'late success' })
  await vi.waitFor(() => expect(state.busy.crew).toBe(false))
  expect(api.git.cancelTurn).toHaveBeenCalledTimes(1)
  expect(api.git.endTurn).not.toHaveBeenCalled()
  expect(api.voice.tts).not.toHaveBeenCalled()
})
