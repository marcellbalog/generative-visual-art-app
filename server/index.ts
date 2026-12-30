import express, { type NextFunction, type Request, type Response } from 'express'
import path from 'node:path'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createAiRouter } from './opencode/routes.js'
import { OpenCodeAssistantService } from './opencode/provider.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const app = express()
const assistant = new OpenCodeAssistantService()

app.disable('x-powered-by')
app.use(express.json({ limit: '2mb' }))

// Allow only local dev origins to call the bridge directly (Vite proxies /api in dev anyway).
app.use((req: Request, res: Response, next: NextFunction) => {
  const origin = req.headers.origin
  if (origin && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin)
    res.setHeader('Vary', 'Origin')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS')
    if (req.method === 'OPTIONS') {
      res.sendStatus(204)
      return
    }
  }
  next()
})

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true, service: 'lumadisplay-bridge', mode: assistant.mode })
})

app.use('/api/ai', createAiRouter(assistant))

app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'Unknown API route.' })
})

// Serve the built frontend when available (npm run build && npm start).
const distDir = path.resolve(__dirname, '../dist')
if (existsSync(distDir)) {
  app.use(express.static(distDir))
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.method === 'GET' && !req.path.startsWith('/api')) {
      res.sendFile(path.join(distDir, 'index.html'))
    } else {
      next()
    }
  })
}

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  const message = err instanceof Error ? err.message : 'Unexpected bridge error'
  console.error('[lumadisplay-bridge] error:', message)
  if (!res.headersSent) res.status(500).json({ error: 'Unexpected error in the local bridge.' })
})

const port = Number(process.env.BRIDGE_PORT ?? 8787)
const host = '127.0.0.1'

app.listen(port, host, () => {
  const modeLabel = assistant.mode === 'mock' ? ' - AI provider: MOCK (development only)' : ' - AI provider: OpenCode (local server)'
  console.log(`[lumadisplay-bridge] listening on http://${host}:${port}${modeLabel}`)
  if (!existsSync(distDir)) {
    console.log('[lumadisplay-bridge] frontend not built yet; use `npm run dev` for Vite or `npm run build && npm start`.')
  }
})
