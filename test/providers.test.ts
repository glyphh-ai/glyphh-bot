import { afterAll, describe, expect, it, vi } from 'vitest'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { checkAccess, runCodex } from '../src/main/providers'
import type { RunParams } from '../src/shared/types'
import { send } from '../src/renderer/src/engine'

const folder = mkdtempSync(join(tmpdir(), 'glyphh-tests-'))
afterAll(() => rmSync(folder, { recursive: true, force: true }))
const bin = join(folder, 'cli')
writeFileSync(bin, `#!/bin/sh
if [ "$1" = "exec" ]; then
  echo '{"type":"thread.started","thread_id":"abc"}'
  echo '{"type":"item.completed","item":{"type":"agent_message","text":"OK"}}'
  if [ -z "$INCOMPLETE" ]; then echo '{"type":"turn.completed"}'; fi
  printf '%s\\n' "$@" > "$LOG"
else
  echo "$RESULT"
fi
`, { mode: 0o700 })

describe('live access protocol', () => {
  it('blocks Claude organization denials even with a successful subtype and exit code', async () => {
    const result = 'Your organization has disabled Claude subscription access for Claude Code'
    for (const is_error of [true, false]) {
      await expect(checkAccess('claude', bin, { RESULT: JSON.stringify({ subtype: 'success', is_error, result }) }))
        .rejects.toThrow(/disabled Claude subscription access.*Codex/)
    }
  })
  it('requires an actual successful reply', async () => {
    for (const RESULT of ['bad', '{"subtype":"success","is_error":true,"result":"OK"}', '{"loggedIn":true}']) {
      await expect(checkAccess('claude', bin, { RESULT })).rejects.toThrow(/access check failed/)
    }
    await checkAccess('claude', bin, { RESULT: '{"subtype":"success","is_error":false,"result":"OK"}' })
  })
  it('checks Codex in isolation and never resumes a Claude session', async () => {
    const { readFileSync } = await import('node:fs')
    const env = { LOG: join(folder, 'args') }
    const args = () => readFileSync(env.LOG, 'utf8').split('\n')
    await checkAccess('codex', bin, env)
    expect(args()).toEqual(expect.arrayContaining(['--ephemeral', 'read-only']))
    const params: RunParams = { provider: 'codex', runId: 'id', cwd: folder, prompt: 'test',
      systemAppend: 'persona', resume: 'claude-id', model: 'sonnet', permissionMode: 'auto', connectors: 'all' }
    const events = vi.fn()
    const result = await runCodex(bin, env, params, false, events)
    expect(result).toEqual({ text: 'OK', sessionId: 'codex:abc' })
    expect(events).toHaveBeenCalledWith({ runId: 'id', kind: 'delta', text: 'OK' })
    expect(args()).not.toContain('resume')
    expect(args()).not.toContain('sonnet')
    const failed = await runCodex(bin, { ...env, INCOMPLETE: '1' }, { ...params, resume: result.sessionId }, true, events)
    expect(args()).toEqual(expect.arrayContaining(['resume', 'abc', 'workspace-write']))
    expect(failed.error).toBeTruthy()
  })
})

vi.mock('../src/renderer/src/voice', () => ({ speak: vi.fn(), stopSpeaking: vi.fn(), mic: { stop: vi.fn() } }))
vi.mock('../src/renderer/src/catArt', () => ({ PART_NAMES: { head: ['a'], eye: ['b'], tail: ['c'] } }))
const { state, api, addMsg } = vi.hoisted(() => ({
  state: {
    settings: { provider: 'claude', swarm: true, rounds: 2 },
    bots: ['one', 'two'].map(id => ({ id, inCrew: true, look: { head: 0, eye: 0, tail: 0, extra: 'none', accessory: 'none' } })),
    busy: { crew: false }, msgs: {}, accessError: ''
  },
  api: {
    agent: { check: vi.fn(), run: vi.fn() },
    git: { beginTurn: vi.fn(), cancelTurn: vi.fn(), endTurn: vi.fn() }
  },
  addMsg: vi.fn(() => ({ id: 'msg' }))
}))
vi.mock('../src/renderer/src/store', () => ({
  get: () => state, api, addMsg, uid: () => 'run', why: (e: Error) => e.message,
  set: (patch: unknown) => Object.assign(state, typeof patch === 'function' ? patch(state) : patch),
  toast: vi.fn(), setStatus: vi.fn(), refreshProbe: vi.fn(), refreshFiles: vi.fn(), patchMsg: vi.fn()
}))

describe('task gate', () => {
  it('prevents Crew and direct messages, branches and turns before access is granted', async () => {
    api.agent.check.mockRejectedValue(new Error('denied'))
    for (const room of ['crew', 'one']) expect(await send('task', room)).toBe(false)
    expect(state.accessError).toBe('denied')
    expect(api.git.beginTurn).not.toHaveBeenCalled()
    expect(api.agent.run).not.toHaveBeenCalled()
    expect(addMsg).not.toHaveBeenCalled()
  })
  it('stops all rounds without publishing when a provider fails mid-task', async () => {
    api.agent.check.mockResolvedValue(undefined)
    api.git.beginTurn.mockResolvedValue({ base: 'main', baseSha: 'xyz' })
    api.agent.run.mockResolvedValue({ text: '', error: 'denied' })
    expect(await send('task', 'crew')).toBe(true)
    await vi.waitFor(() => expect(state.busy.crew).toBe(false))
    expect(api.agent.run).toHaveBeenCalledTimes(1)
    expect(api.git.cancelTurn).toHaveBeenCalledTimes(1)
    expect(api.git.endTurn).not.toHaveBeenCalled()
  })
})
