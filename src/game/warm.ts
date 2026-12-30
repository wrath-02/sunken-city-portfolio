import * as THREE from 'three'

/** A first meeting with the graphics card is slow: programs compile, pipelines are made,
 *  shapes and pictures travel over. This gets it all done out of sight, a little per frame,
 *  so that nothing stops the game when it comes into view. */

const LAYER = 9
export type Warm = (o: THREE.Object3D, onStep?: (done: number) => void) => Promise<void>
const frame = () => new Promise<void>((r) => { const t = setTimeout(r, 60); requestAnimationFrame(() => { clearTimeout(t); r() }) }) // hidden tabs get no frames

/** two things alike in this share everything that is slow to make */
const sort = (m: THREE.Mesh) => {
  const a = m.material as THREE.MeshStandardMaterial, many = m as unknown as THREE.InstancedMesh, skin = m as unknown as THREE.SkinnedMesh
  return [a.type, a.customProgramCacheKey(), a.side, a.transparent, a.blending, a.alphaTest > 0, ...[a.map, a.normalMap, a.roughnessMap, a.metalnessMap, a.emissiveMap, a.envMap].map(Boolean), many.isInstancedMesh, !!many.instanceColor, skin.isSkinnedMesh, m.castShadow, Object.keys(m.geometry.attributes)].join()
}

/** `busy`: someone is playing, so take it one small step at a time */
export function warmer(renderer: THREE.WebGLRenderer, scene: THREE.Scene, alive: () => boolean, busy: () => boolean): Warm {
  const met = new Set<string>()
  // the same kind of picture the game draws into: another kind would mean another set of programs
  const target = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(8, 8, THREE.UnsignedIntType) })
  const eye = new THREE.PerspectiveCamera(50, 1, 0.1, 1100)
  const into = <T,>(f: () => T) => { const old = renderer.getRenderTarget(); renderer.setRenderTarget(target); try { return f() } finally { renderer.setRenderTarget(old) } }

  return async (o, onStep) => {
    const own = !o.parent && o !== scene, things: { o: THREE.Mesh; mask: number; cost: number }[] = []
    o.traverse((q) => {
      const m = q as THREE.Mesh
      if (!m.material || !m.geometry) return
      const g = m.geometry, n = g.index?.count ?? g.attributes.position?.count ?? 0
      things.push({ o: m, mask: m.layers.mask, cost: g.attributes.position?.count > 0 ? n : 0 })
    })
    // whatever is new stays out of the picture until it is ready
    if (own) { for (const t of things) t.o.layers.mask = 0; scene.add(o) }
    try {
      scene.traverse((q) => { if ((q as THREE.Light).isLight) q.layers.enable(LAYER) })
      eye.layers.enable(LAYER)
      await into(() => renderer.compileAsync(own ? o : scene, eye, scene))
      eye.layers.set(LAYER)
      for (let i = 0; i < things.length && alive();) {
        const some: typeof things = []
        let fresh = 0
        for (let sum = 0; i < things.length && some.length < 8 && (!some.length || sum + things[i].cost < 400000); i++) {
          const k = sort(things[i].o)
          if (!met.has(k)) { if (busy() && some.length) break; met.add(k); fresh++ }
          some.push(things[i]); sum += things[i].cost
          if (fresh && busy()) { i++; break }
        }
        const seen = new Map<THREE.Object3D, boolean>(), back: (() => void)[] = []
        for (const { o: m, mask } of some) {
          const cull = m.frustumCulled, many = m as unknown as THREE.InstancedMesh, count = many.count
          m.layers.mask = 1 << LAYER; m.frustumCulled = false
          if (many.isInstancedMesh && !count) many.count = 1
          back.push(() => { m.layers.mask = own ? 0 : mask; m.frustumCulled = cull; if (many.isInstancedMesh) many.count = count })
          for (let p: THREE.Object3D | null = m; p; p = p.parent) if (!seen.has(p)) { seen.set(p, p.visible); p.visible = true }
        }
        renderer.shadowMap.needsUpdate = true
        try { into(() => renderer.render(scene, eye)) } finally {
          for (const f of back) f()
          for (const [p, v] of seen) p.visible = v
          renderer.shadowMap.needsUpdate = true // that one only had these few things in it
        }
        onStep?.(i / things.length)
        await frame()
        if (fresh && busy()) { await frame(); await frame(); await frame() }
      }
    } finally {
      if (own) { scene.remove(o); for (const t of things) t.o.layers.mask = t.mask }
    }
  }
}

/** Load a picture and unpack it off the main thread, where the browser can. */
const old = /^((?!chrome|android).)*safari/i.test(navigator.userAgent) && +(navigator.userAgent.match(/Version\/(\d+)/)?.[1] ?? 0) < 17
export async function picture(url: string): Promise<THREE.Texture> {
  if (typeof createImageBitmap === 'undefined' || old) return new THREE.TextureLoader().loadAsync(url)
  const r = await fetch(url)
  if (!r.ok) throw new Error(`${url}: ${r.status}`)
  const t = new THREE.Texture(await createImageBitmap(await r.blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }) as unknown as HTMLImageElement)
  t.flipY = false
  t.needsUpdate = true
  return t
}
