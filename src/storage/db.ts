import Dexie, { type Table } from 'dexie'
import type { ArtProject } from '../types'

/**
 * Browser-side project storage (IndexedDB via Dexie).
 * Full project documents — recipe, layers, snapshots — are stored here, never
 * only in localStorage. localStorage is reserved for tiny UI preferences.
 */
class LumaForgeDatabase extends Dexie {
  projects!: Table<ArtProject, string>

  constructor() {
    super('lumaforge-studio')
    this.version(1).stores({
      projects: 'id, updatedAt, createdAt, name',
    })
  }
}

let dbInstance: LumaForgeDatabase | null = null

function db(): LumaForgeDatabase {
  if (!dbInstance) dbInstance = new LumaForgeDatabase()
  return dbInstance
}

export const projectRepo = {
  async list(): Promise<ArtProject[]> {
    const all = await db().projects.toArray()
    return all.sort((a, b) => (b.updatedAt > a.updatedAt ? 1 : b.updatedAt < a.updatedAt ? -1 : 0))
  },

  async get(id: string): Promise<ArtProject | undefined> {
    return db().projects.get(id)
  },

  async put(project: ArtProject): Promise<void> {
    await db().projects.put(project)
  },

  async remove(id: string): Promise<void> {
    await db().projects.delete(id)
  },

  async count(): Promise<number> {
    return db().projects.count()
  },

  async clear(): Promise<void> {
    await db().projects.clear()
  },
}
