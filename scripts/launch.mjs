// One-click launcher for lumadisplay.
//
//   node scripts/launch.mjs              install if needed, rebuild if stale, start server, open browser
//   node scripts/launch.mjs --rebuild    force a production rebuild first
//   node scripts/launch.mjs --mock       start with the clearly-labeled development mock AI provider
//   node scripts/launch.mjs --no-browser start the server without opening a browser
//
// It is also what run-lumadisplay.cmd / run-lumadisplay.command call, so a double-click
// is enough on Windows, macOS and Linux.

import { spawn, spawnSync } from 'node:child_process'
import { existsSync, readdirSync, statSync } from 'node:fs'
import http from 'node:http'
import net from 'node:net'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
process.chdir(root)

const flags = new Set(process.argv.slice(2))
const forceRebuild = flags.has('--rebuild') || flags.has('--build')
const useMockAi = flags.has('--mock')
const noBrowser = flags.has('--no-browser')

const isWin = process.platform === 'win32'
const isMac = process.platform === 'darwin'
const BASE_PORT = Number(process.env.BRIDGE_PORT ?? 8787)
const PORT_SCAN = 12

function log(msg) {
  console.log(`[lumadisplay] ${msg}`)
}

function fail(msg) {
  console.error(`\n[lumadisplay] ${msg}\n`)
  process.exit(1)
}

// ---------------------------------------------------------------- dependency + build checks
function mtime(file) {
  try {
    return statSync(file).mtimeMs
  } catch {
    return 0
  }
}

function newestMtime(target) {
  if (!existsSync(target)) return 0
  const st = statSync(target)
  if (!st.isFile()) {
    let newest = 0
    for (const entry of readdirSync(target, { withFileTypes: true })) {
      const full = path.join(target, entry.name)
      newest = Math.max(newest, entry.isDirectory() ? newestMtime(full) : mtime(full))
    }
    return newest
  }
  return st.mtimeMs
}

function runStep(label, command) {
  log(`${label}...`)
  const res = spawnSync(command, { cwd: root, stdio: 'inherit', shell: true })
  if (res.error) fail(`Could not run "${command}": ${res.error.message}`)
  if (res.status !== 0) fail(`Step failed: ${label} (exit code ${res.status ?? 'unknown'})`)
}

function ensureDependencies() {
  const nodeModules = path.join(root, 'node_modules')
  const marker = path.join(nodeModules, '.package-lock.json')
  const pkg = path.join(root, 'package.json')
  const needsInstall = !existsSync(nodeModules) || !existsSync(path.join(nodeModules, 'vite')) || !existsSync(marker) || mtime(pkg) > mtime(marker)
  if (!needsInstall) {
    log('Dependencies are up to date.')
    return
  }
  log('Installing dependencies (first run only - this can take a minute)...')
  runStep('Installing npm packages', 'npm install --no-audit --no-fund')
}

function ensureBuild() {
  const distIndex = path.join(root, 'dist', 'index.html')
  const serverEntry = path.join(root, 'dist-server', 'index.js')
  const sources = ['src', 'server', 'public', 'index.html', 'package.json', 'vite.config.ts', 'tsconfig.json', 'tsconfig.server.json']
  const builtAt = Math.min(mtime(distIndex), mtime(serverEntry))
  const sourceChanged = sources.some((src) => newestMtime(path.join(root, src)) > builtAt)
  const needsBuild = forceRebuild || !existsSync(distIndex) || !existsSync(serverEntry) || sourceChanged
  if (!needsBuild) {
    log('Production build is up to date.')
    return
  }
  log(forceRebuild ? 'Rebuilding lumadisplay (requested)...' : 'Building lumadisplay (first run or sources changed)...')
  runStep('Building lumadisplay', 'npm run build')
}

// ---------------------------------------------------------------- port helpers
function probeLumadisplay(port) {
  return new Promise((resolve) => {
    const req = http.get({ host: '127.0.0.1', port, path: '/api/health', timeout: 700 }, (res) => {
      let body = ''
      res.on('data', (chunk) => (body += chunk))
      res.on('end', () => {
        try {
          const json = JSON.parse(body)
          resolve(json && json.service === 'lumadisplay-bridge' ? json : null)
        } catch {
          resolve(null)
        }
      })
    })
    req.on('error', () => resolve(null))
    req.on('timeout', () => {
      req.destroy()
      resolve(null)
    })
  })
}

function waitForHealth(port, timeoutMs) {
  const start = Date.now()
  return new Promise((resolve) => {
    const attempt = async () => {
      const health = await probeLumadisplay(port)
      if (health) return resolve(health)
      if (Date.now() - start > timeoutMs) return resolve(null)
      setTimeout(attempt, 250)
    }
    void attempt()
  })
}

function isPortFree(port) {
  return new Promise((resolve) => {
    const srv = net.createServer()
    srv.once('error', () => resolve(false))
    srv.once('listening', () => srv.close(() => resolve(true)))
    srv.listen(port, '127.0.0.1')
  })
}

function openBrowser(url) {
  if (noBrowser) return
  try {
    let command
    if (isWin) command = `start "" "${url}"`
    else if (isMac) command = `open "${url}"`
    else command = `xdg-open "${url}"`
    const child = spawn(command, { shell: true, stdio: 'ignore', detached: true })
    child.on('error', () => log(`Could not open a browser automatically - open ${url} manually.`))
    child.unref()
  } catch {
    log(`Could not open a browser automatically - open ${url} manually.`)
  }
}

function printBanner(url, info) {
  const line = '='.repeat(58)
  console.log(`\n${line}`)
  console.log('  lumadisplay is running')
  console.log(`  Studio + AI bridge:  ${url}`)
  if (useMockAi || info?.mode === 'mock') {
    console.log('  AI provider:         MOCK (development only - simulated responses)')
  } else {
    console.log('  AI provider:         OpenCode (optional - start `opencode serve` to connect)')
  }
  console.log(`\n  Keep this window open while you create. Press Ctrl+C to stop.`)
  console.log(`${line}\n`)
}

// ---------------------------------------------------------------- main
async function main() {
  log('Starting lumadisplay...')

  // 1. Reuse an instance that is already running.
  if (!forceRebuild && !useMockAi) {
    for (let i = 0; i < PORT_SCAN; i++) {
      const port = BASE_PORT + i
      const health = await probeLumadisplay(port)
      if (health) {
        const url = `http://127.0.0.1:${port}`
        log(`lumadisplay is already running at ${url} - opening it.`)
        openBrowser(url)
        return
      }
    }
  }

  // 2. Dependencies + build.
  ensureDependencies()
  ensureBuild()

  // 3. Pick a free port (next free one if the preferred port is occupied by something else).
  let port = null
  for (let i = 0; i < PORT_SCAN; i++) {
    const candidate = BASE_PORT + i
    if (await isPortFree(candidate)) {
      port = candidate
      break
    }
  }
  if (port === null) fail(`No free port found between ${BASE_PORT} and ${BASE_PORT + PORT_SCAN - 1}. Close the program using it or set BRIDGE_PORT.`)

  // 4. Start the compiled production server (serves the built app + /api).
  const serverEntry = path.join(root, 'dist-server', 'index.js')
  if (!existsSync(serverEntry)) fail('Compiled server was not found (dist-server/index.js). Run "npm run build" and try again.')
  const env = { ...process.env, BRIDGE_PORT: String(port) }
  if (useMockAi) env.LUMADISPLAY_AI_MODE = 'mock'
  else if (!env.LUMADISPLAY_AI_MODE) env.LUMADISPLAY_AI_MODE = 'opencode'

  const server = spawn(process.execPath, [serverEntry], { cwd: root, env, stdio: 'inherit' })
  let shuttingDown = false
  const stop = (code = 0) => {
    if (shuttingDown) return
    shuttingDown = true
    try {
      server.kill()
    } catch {
      // already gone
    }
    process.exit(code)
  }
  process.on('SIGINT', () => stop(0))
  process.on('SIGTERM', () => stop(0))
  process.on('exit', () => {
    try {
      server.kill()
    } catch {
      // ignore
    }
  })
  server.on('exit', (code) => {
    if (!shuttingDown) {
      console.error(`\n[lumadisplay] The local server stopped unexpectedly (exit code ${code ?? 'unknown'}).`)
      process.exit(code ?? 1)
    }
  })

  const health = await waitForHealth(port, 20_000)
  if (!health) fail('The local server did not become ready in time. Check the messages above.')
  const url = `http://127.0.0.1:${port}`
  printBanner(url, health)
  openBrowser(url)
}

main().catch((err) => fail(err instanceof Error ? err.message : String(err)))
