// Self-contained Playwright runner.
//   node scripts/run-e2e.mjs core           -> studio.spec.ts against the normal dev stack
//   node scripts/run-e2e.mjs ai-mock        -> ai-mock.spec.ts against a bridge in mock AI mode
//   node scripts/run-e2e.mjs opencode-fake  -> opencode-real-provider.spec.ts against the fake OpenCode protocol server
//
// Servers already running on the required ports are reused (and validated for the
// required mode). Otherwise this script starts them, waits until ready, runs the
// matching Playwright spec and cleans everything up again.

import { spawn, spawnSync } from 'node:child_process'
import path from 'node:path'
import process from 'node:process'

const mode = process.argv[2] ?? 'core'
const isWin = process.platform === 'win32'
const children = []

const SPECS = {
  core: 'e2e/studio.spec.ts',
  'ai-mock': 'e2e/ai-mock.spec.ts',
  'opencode-fake': 'e2e/opencode-real-provider.spec.ts',
  'opencode-service': 'e2e/opencode-service.spec.ts',
}

if (!SPECS[mode]) {
  console.error(`Unknown e2e mode "${mode}". Use core | ai-mock | opencode-fake.`)
  process.exit(1)
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function fetchWithTimeout(url, ms = 2000) {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), ms)
  try {
    return await fetch(url, { signal: ctrl.signal })
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

async function waitFor(label, fn, timeoutMs = 90_000) {
  const start = Date.now()
  while (Date.now() - start < timeoutMs) {
    const ok = await fn()
    if (ok) return true
    await sleep(600)
  }
  throw new Error(`Timed out waiting for ${label} after ${Math.round(timeoutMs / 1000)}s`)
}

function startService(label, command, env = {}) {
  const child = spawn(command, {
    cwd: process.cwd(),
    env: { ...process.env, ...env },
    shell: true,
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: !isWin,
  })
  const prefix = `[${label}]`
  const relay = (stream, target) => {
    let buf = ''
    stream.on('data', (chunk) => {
      buf += chunk.toString()
      const lines = buf.split(/\r?\n/)
      buf = lines.pop() ?? ''
      for (const line of lines) if (line.trim()) target.write(`${prefix} ${line}\n`)
    })
  }
  relay(child.stdout, process.stdout)
  relay(child.stderr, process.stderr)
  child.on('exit', (code) => {
    if (code !== 0 && code !== null) process.stderr.write(`${prefix} exited with code ${code}\n`)
  })
  children.push(child)
  return child
}

function killTree(child) {
  if (!child || child.killed) return
  try {
    if (isWin) spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' })
    else process.kill(-child.pid, 'SIGTERM')
  } catch {
    // already gone
  }
}

function cleanup() {
  for (const c of children) killTree(c)
}

async function devStackUp() {
  const r = await fetchWithTimeout('http://localhost:5173/', 1500)
  return !!r && r.status < 500
}
async function bridgeHealth() {
  const r = await fetchWithTimeout('http://127.0.0.1:8787/api/health', 1500)
  if (!r || !r.ok) return null
  try {
    return await r.json()
  } catch {
    return null
  }
}
async function fakeServerUp() {
  const r = await fetchWithTimeout('http://127.0.0.1:4096/config', 1200)
  return !!r // 401 when password protected, 200 otherwise -> both mean "something is listening"
}

async function fakeServiceUp() {
  const r = await fetchWithTimeout('http://127.0.0.1:4097/api/_debug/requests', 1200)
  return !!r && r.ok
}

async function waitDevReady() {
  await waitFor('Vite dev server (http://localhost:5173)', devStackUp, 60_000)
  await waitFor('AI bridge (http://127.0.0.1:8787/api/health)', async () => !!(await bridgeHealth()), 40_000)
}

async function main() {
  const spec = SPECS[mode]

  if (mode === 'core') {
    if (!(await devStackUp()) && !(await bridgeHealth())) {
      console.log('[run-e2e] starting dev stack (normal AI mode; local OpenCode service discovery disabled for deterministic offline tests)...')
      startService('dev', 'npm run dev', { LUMADISPLAY_DISABLE_LOCAL_SERVICE: '1' })
    } else {
      console.log('[run-e2e] reusing already running dev stack')
    }
    await waitDevReady()
  }

  if (mode === 'ai-mock') {
    if (await devStackUp()) {
      const health = await bridgeHealth()
      if (!health || health.mode !== 'mock') {
        console.error('[run-e2e] A dev stack is already running but the bridge is not in mock mode. Stop it first, or start with LUMADISPLAY_AI_MODE=mock.')
        process.exit(1)
      }
      console.log('[run-e2e] reusing already running dev stack (mock AI mode)')
    } else {
      console.log('[run-e2e] starting dev stack with LUMADISPLAY_AI_MODE=mock...')
      startService('dev', 'npm run dev', { LUMADISPLAY_AI_MODE: 'mock' })
    }
    await waitDevReady()
    const health = await bridgeHealth()
    if (!health || health.mode !== 'mock') throw new Error('Bridge did not start in mock mode')
  }

  if (mode === 'opencode-fake') {
    if (!(await fakeServerUp())) {
      console.log('[run-e2e] starting fake OpenCode protocol server on http://127.0.0.1:4096 (password: secret, flaky first reply)...')
      startService('fake-opencode', 'node scripts/fake-opencode.mjs', { FAKE_OPENCODE_PASSWORD: 'secret', FAKE_OPENCODE_FLAKY: '1' })
      await waitFor('fake OpenCode server (http://127.0.0.1:4096)', fakeServerUp, 20_000)
    } else {
      console.log('[run-e2e] reusing server already listening on 127.0.0.1:4096')
    }
    if (!(await devStackUp()) && !(await bridgeHealth())) {
      console.log('[run-e2e] starting dev stack (manual OpenCode server SDK mode; app service discovery disabled)...')
      startService('dev', 'npm run dev', { LUMADISPLAY_DISABLE_LOCAL_SERVICE: '1' })
    } else {
      const health = await bridgeHealth()
      if (health && health.mode === 'mock') {
        console.error('[run-e2e] The running bridge is in mock mode; opencode-real-provider.spec.ts needs the real OpenCode provider path.')
        process.exit(1)
      }
      console.log('[run-e2e] reusing already running dev stack')
    }
    await waitDevReady()
  }

  if (mode === 'opencode-service') {
    const regFile = path.resolve('e2e-artifacts/fake-service/opencode/service.json')
    if ((await devStackUp()) || (await bridgeHealth())) {
      console.error('[run-e2e] A dev stack is already running. Stop it before running opencode-service tests so the bridge can be started with LUMADISPLAY_OPENCODE_SERVICE_FILE pointing at the fake service.')
      process.exit(1)
    }
    if (!(await fakeServiceUp())) {
      console.log('[run-e2e] starting fake OpenCode desktop service on http://127.0.0.1:4097 (v2.7.0, basic auth, flaky first JSON reply)...')
      startService('fake-opencode-service', 'node scripts/fake-opencode-service.mjs', {
        FAKE_SERVICE_FLAKY: '1',
        FAKE_SERVICE_REGISTRATION_FILE: regFile,
        FAKE_SERVICE_PORT: '4097',
      })
      await waitFor('fake OpenCode service (http://127.0.0.1:4097)', fakeServiceUp, 20_000)
    } else {
      console.log('[run-e2e] reusing server already listening on 127.0.0.1:4097')
    }
    console.log('[run-e2e] starting dev stack with LUMADISPLAY_OPENCODE_SERVICE_FILE pointing at the fake service registration...')
    startService('dev', 'npm run dev', { LUMADISPLAY_OPENCODE_SERVICE_FILE: regFile })
    await waitDevReady()
  }

  console.log(`[run-e2e] running Playwright: ${spec}`)
  const code = await new Promise((resolve) => {
    const runner = spawn(`npx playwright test ${spec} --reporter=line`, {
      cwd: process.cwd(),
      env: { ...process.env, E2E_MANAGED_SERVERS: '1' },
      shell: true,
      stdio: 'inherit',
    })
    runner.on('exit', (c) => resolve(c ?? 1))
  })
  cleanup()
  process.exit(code)
}

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    cleanup()
    process.exit(1)
  })
}

main().catch((err) => {
  console.error('[run-e2e]', err.message)
  cleanup()
  process.exit(1)
})
