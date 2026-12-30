import { Router, type Request, type Response } from 'express'
import { BridgeError, OpenCodeAssistantService } from './provider.js'

function handleError(err: unknown, res: Response) {
  if (err instanceof BridgeError) {
    if (!res.headersSent) res.status(err.status).json({ error: err.message })
    return
  }
  const message = err instanceof Error ? err.message : 'Unexpected bridge error'
  console.error('[lumadisplay-bridge] request failed:', message)
  if (!res.headersSent) res.status(500).json({ error: 'Unexpected error in the local bridge. Check the bridge terminal for details.' })
}

function bindAbort(req: Request): AbortController {
  const controller = new AbortController()
  req.on('close', () => {
    if (!req.complete) controller.abort()
  })
  return controller
}

export function createAiRouter(service: OpenCodeAssistantService): Router {
  const router = Router()

  router.get('/status', async (req: Request, res: Response) => {
    try {
      const status = await service.getStatus(req.query.force === '1')
      res.json(status)
    } catch (err) {
      handleError(err, res)
    }
  })

  router.post('/test', async (_req: Request, res: Response) => {
    try {
      const status = await service.getStatus(true)
      res.json(status)
    } catch (err) {
      handleError(err, res)
    }
  })

  router.get('/config', (_req: Request, res: Response) => {
    res.json(service.getConfigSummary())
  })

  router.post('/config', (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as { serverUrl?: unknown; password?: unknown }
      const serverUrl =
        body.serverUrl === null || typeof body.serverUrl === 'string' ? (body.serverUrl as string | null) : undefined
      const password = body.password === null || typeof body.password === 'string' ? (body.password as string | null) : undefined
      service.setConfig({ serverUrl, password })
      // Never echo the password back.
      res.json(service.getConfigSummary())
    } catch (err) {
      handleError(err, res)
    }
  })

  router.get('/models', async (_req: Request, res: Response) => {
    try {
      const out = await service.listModels()
      res.json(out)
    } catch (err) {
      handleError(err, res)
    }
  })

  router.post('/recipe', async (req: Request, res: Response) => {
    try {
      const controller = bindAbort(req)
      const body = (req.body ?? {}) as Record<string, unknown>
      const out = await service.generateRecipe({
        mode: body.mode as 'create' | 'modify' | 'variation',
        prompt: body.prompt as string,
        catalog: body.catalog,
        context: body.context as { recipe?: unknown; selectedLayerId?: string } | undefined,
        model: body.model as { providerID: string; modelID: string } | undefined,
        requestId: typeof body.requestId === 'string' ? body.requestId : undefined,
        signal: controller.signal,
      })
      res.json(out)
    } catch (err) {
      handleError(err, res)
    }
  })

  router.post('/explain', async (req: Request, res: Response) => {
    try {
      const controller = bindAbort(req)
      const body = (req.body ?? {}) as Record<string, unknown>
      const out = await service.explainComposition({
        mode: body.mode as 'explain' | 'directions',
        prompt: typeof body.prompt === 'string' ? body.prompt : undefined,
        catalog: body.catalog,
        context: body.context as { recipe?: unknown; selectedLayerId?: string } | undefined,
        model: body.model as { providerID: string; modelID: string } | undefined,
        requestId: typeof body.requestId === 'string' ? body.requestId : undefined,
        signal: controller.signal,
      })
      res.json(out)
    } catch (err) {
      handleError(err, res)
    }
  })

  router.post('/cancel', (req: Request, res: Response) => {
    const body = (req.body ?? {}) as { requestId?: unknown }
    const cancelled = typeof body.requestId === 'string' ? service.cancel(body.requestId) : false
    res.json({ cancelled })
  })

  return router
}
