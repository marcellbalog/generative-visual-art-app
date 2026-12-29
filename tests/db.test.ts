import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { projectRepo } from '../src/storage/db'
import { createStarterProject } from '../src/effects/factory'
import { parseProjectFile, projectFileText } from '../src/schemas/recipe'

describe('IndexedDB project repository', () => {
  beforeEach(async () => {
    await projectRepo.clear()
  })

  it('stores, lists (most recent first), updates and removes full project documents', async () => {
    const a = createStarterProject('Project A')
    a.updatedAt = '2026-01-01T00:00:00.000Z'
    const b = createStarterProject('Project B')
    b.updatedAt = '2026-02-01T00:00:00.000Z'
    await projectRepo.put(a)
    await projectRepo.put(b)
    expect(await projectRepo.count()).toBe(2)
    let list = await projectRepo.list()
    expect(list.map((p) => p.name)).toEqual(['Project B', 'Project A'])

    // Update b with a richer recipe (multi-layer + snapshot) and read it back intact.
    b.recipe.layers.push({ ...b.recipe.layers[0], id: 'second-layer', name: 'Overlay' })
    b.snapshots.push({ id: 'snap1', name: 'Saved', createdAt: new Date().toISOString(), recipe: structuredClone(b.recipe) })
    b.updatedAt = '2026-03-01T00:00:00.000Z'
    await projectRepo.put(b)
    const loaded = await projectRepo.get(b.id)
    expect(loaded?.recipe.layers).toHaveLength(2)
    expect(loaded?.snapshots).toHaveLength(1)
    // Representation survives a JSON round trip (i.e. contains no GPU objects or class instances).
    expect(parseProjectFile(projectFileText(loaded!)).recipe).toEqual(loaded!.recipe)
    list = await projectRepo.list()
    expect(list[0].id).toBe(b.id)

    await projectRepo.remove(a.id)
    expect(await projectRepo.count()).toBe(1)
    expect(await projectRepo.get(a.id)).toBeUndefined()
  })
})
