import { execFile, spawn } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import type { AgentEvent, Provider, RunParams, RunResult } from '../shared/types'

const ping = 'Reply with exactly OK. Do not use tools.'
const isolated = () => mkdtempSync(join(tmpdir(), 'glyphh-check-'))

export function denied(text: string): boolean {
  return /disabled.{0,80}subscription access|subscription access.{0,80}disabled|organization.{0,80}disabled.{0,50}claude code/i.test(text)
}

const disabled = 'Your organization has disabled Claude subscription access for Claude Code. Choose Codex CLI in Settings or contact your administrator.'

function codexArgs(write: boolean): string[] {
  return ['exec', '--json', '--skip-git-repo-check', '--ignore-user-config',
    '--sandbox', write ? 'workspace-write' : 'read-only', '-c', 'approval_policy="never"']
}

// Login metadata alone cannot tell us whether an organization permits inference.
export async function checkAccess(provider: Provider, bin: string, env: NodeJS.ProcessEnv, model = '', signal?: AbortSignal): Promise<void> {
  const name = provider === 'claude' ? 'Claude Code' : 'Codex CLI'
  if (!bin) throw new Error(name + ' was not found. Check Settings.')
  const cwd = isolated()
  try {
    const args = provider === 'claude'
      ? ['-p', '--output-format', 'json', '--no-session-persistence', '--safe-mode',
        '--tools', '', '--strict-mcp-config', '--max-turns', '1', ...(model ? ['--model', model] : []), ping]
      : [...codexArgs(false), '--ephemeral', ping]
    const { stdout, stderr, failed, timeout } = await new Promise<{
      stdout: string; stderr: string; failed: boolean; timeout: boolean
    }>((resolve) => {
      const child = execFile(bin, args, { cwd, env, signal, timeout: 45000 }, (err, stdout, stderr) =>
        resolve({ stdout, stderr, failed: !!err, timeout: !!err?.killed }))
      child.stdin?.end()
    })
    if (timeout) throw new Error(name + ' access check timed out. Try again.')
    if (provider === 'claude' && denied(stdout + stderr)) throw new Error(disabled)
    let reason = ''
    try {
      if (provider === 'claude') {
        const result = JSON.parse(stdout)
        if (!failed && result.subtype === 'success' && !result.is_error && /^OK[.!]?$/i.test(result.result?.trim())) return
        if (result.is_error) reason = result.result
      } else {
        const events = stdout.trim().split('\n').map(line => JSON.parse(line))
        if (!failed && events.some(e => e.type === 'turn.completed') &&
            events.some(e => e.item?.type === 'agent_message' && /^OK[.!]?$/i.test(e.item.text.trim())) &&
            !events.some(e => e.type === 'turn.failed')) return
        reason = events.find(e => e.type === 'turn.failed')?.error?.message
      }
    } catch { /* Unexpected output must never authorize a run. */ }
    throw new Error(name + ' access check failed. ' + (reason?.slice(0, 300) || 'Check your CLI login, plan and connection, or switch providers in Settings.'))
  } finally {
    rmSync(cwd, { recursive: true, force: true })
  }
}

const runs = new Map<string, AbortController>()

export function stopCodex(id?: string): void {
  if (id) runs.get(id)?.abort()
  else for (const run of runs.values()) run.abort()
}

export async function runCodex(bin: string, env: NodeJS.ProcessEnv, p: RunParams, write: boolean,
  send: (event: AgentEvent) => void, ephemeral = false): Promise<RunResult> {
  const { runId } = p
  const abort = new AbortController()
  const args = codexArgs(write)
  const result: RunResult = { text: '' }
  const dir = p.images?.length || ephemeral ? isolated() : undefined
  try {
    if (ephemeral) args.push('--ephemeral')
    if (p.resume?.startsWith('codex:')) args.push('resume', p.resume.slice(6))
    for (const [i, image] of (p.images ?? []).entries()) {
      const path = join(dir!, String(i) + '.' + (image.mediaType.split('/')[1]?.replace(/[^a-z0-9]/gi, '') || 'png'))
      writeFileSync(path, Buffer.from(image.data, 'base64'))
      args.push('--image', path)
    }
    runs.set(runId, abort)
    const child = spawn(bin, [...args, '-'], { cwd: p.cwd || dir, env, signal: abort.signal })
    const closed = new Promise<number | null>((resolve) => {
      child.on('error', e => { result.error = e.message })
      child.on('close', resolve)
    })
    child.stderr.resume()
    child.stdin.on('error', () => {}) // The CLI can exit before reading stdin.
    child.stdin.end(p.systemAppend + '\n\n' + p.prompt)
    let complete = false
    for await (const line of createInterface({ input: child.stdout })) {
      if (!line.trim()) continue
      let event
      try { event = JSON.parse(line) } catch { result.error = 'Invalid Codex response.'; continue }
      const item = event.item
      if (event.type === 'thread.started') result.sessionId = 'codex:' + event.thread_id
      if (event.type === 'turn.failed') result.error = event.error?.message || 'Codex turn failed.'
      if (event.type === 'turn.completed') complete = true
      if (event.type === 'item.completed' && item?.type === 'agent_message') {
        if (result.text) send({ runId, kind: 'break' })
        result.text = item.text
        send({ runId, kind: 'delta', text: result.text })
      }
      if (item?.type === 'command_execution' || item?.type === 'file_change') {
        if (event.type === 'item.started' || (item.type === 'file_change' && event.type === 'item.completed')) {
          send({ runId, kind: 'tool', id: item.id, name: item.type, detail: item.command ?? item.changes?.map((c: {path: string}) => c.path).join(', ') ?? '' })
        }
        if (event.type === 'item.completed') send({ runId, kind: 'tool_done', id: item.id, error: item.status === 'failed' })
      }
    }
    const code = await closed
    if (abort.signal.aborted) result.error = 'stopped'
    else if (code !== 0 || !complete) result.error ??= 'Codex stopped before finishing. Check Codex CLI access.'
    return result
  } finally {
    runs.delete(runId)
    if (dir) rmSync(dir, { recursive: true, force: true })
  }
}
