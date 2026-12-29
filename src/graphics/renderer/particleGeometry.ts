import * as THREE from 'three'
import { Rng, hashString } from '../../utils/rng'

/**
 * Build the instanced attributes for a particle layer.
 * For every particle we emit `segments` trail ribbons plus one head-flare sprite.
 * Seeds are generated deterministically from the layer seed.
 */
export function buildParticleGeometry(seed: number, count: number, segments: number): THREE.InstancedBufferGeometry {
  const plane = new THREE.PlaneGeometry(1, 1)
  const geo = new THREE.InstancedBufferGeometry()
  geo.index = plane.index ? plane.index.clone() : null
  geo.setAttribute('position', plane.getAttribute('position').clone())
  geo.setAttribute('uv', plane.getAttribute('uv').clone())
  plane.dispose()

  const perParticle = segments + 1
  const total = count * perParticle
  const seeds = new Float32Array(total * 4)
  const aK = new Float32Array(total)
  const aHead = new Float32Array(total)

  const rng = new Rng(hashString(`constellation:${seed}`))
  let idx = 0
  for (let p = 0; p < count; p++) {
    const s0 = rng.next()
    const s1 = rng.next()
    const s2 = rng.next()
    const s3 = rng.next()
    for (let k = 0; k < segments; k++) {
      seeds[idx * 4] = s0
      seeds[idx * 4 + 1] = s1
      seeds[idx * 4 + 2] = s2
      seeds[idx * 4 + 3] = s3
      aK[idx] = k
      aHead[idx] = 0
      idx++
    }
    seeds[idx * 4] = s0
    seeds[idx * 4 + 1] = s1
    seeds[idx * 4 + 2] = s2
    seeds[idx * 4 + 3] = s3
    aK[idx] = 0
    aHead[idx] = 1
    idx++
  }

  const seedAttr = new THREE.InstancedBufferAttribute(seeds, 4)
  const kAttr = new THREE.InstancedBufferAttribute(aK, 1)
  const headAttr = new THREE.InstancedBufferAttribute(aHead, 1)
  geo.setAttribute('aSeed', seedAttr)
  geo.setAttribute('aK', kAttr)
  geo.setAttribute('aHead', headAttr)
  geo.instanceCount = total
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 100)
  return geo
}
