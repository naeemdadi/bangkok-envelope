import { MercatorCoordinate } from 'maplibre-gl'
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MapLibreMap } from 'maplibre-gl'
import * as THREE from 'three'
import type { LngLat, MultiPolygon, Ring, Vec } from '../geo/types'

export interface EnvelopeVolume {
  footprint: MultiPolygon
  heightAt: (p: Vec) => number
  color: string
}

const MAX_EDGE_M = 4
const midpoint = (a: Vec, b: Vec): Vec => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
const dist = (a: Vec, b: Vec) => Math.hypot(a[0] - b[0], a[1] - b[1])

/** Split a triangle until no edge is longer than MAX_EDGE_M, so a non-planar top follows the height function. */
function subdivide(tri: [Vec, Vec, Vec], out: [Vec, Vec, Vec][]) {
  const [a, b, c] = tri
  const lens = [dist(a, b), dist(b, c), dist(c, a)]
  const longest = lens.indexOf(Math.max(...lens))
  if (lens[longest] <= MAX_EDGE_M) {
    out.push(tri)
    return
  }
  const [p, q, r] = longest === 0 ? [a, b, c] : longest === 1 ? [b, c, a] : [c, a, b]
  const m = midpoint(p, q)
  subdivide([p, m, r], out)
  subdivide([m, q, r], out)
}

function steps(a: Vec, b: Vec): Vec[] {
  const n = Math.max(1, Math.ceil(dist(a, b) / MAX_EDGE_M))
  return Array.from({ length: n + 1 }, (_, i) => [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n] as Vec)
}

/** Closed solid: walls from the ground up to the height function and a top that follows it. */
export function volumeGeometry(v: EnvelopeVolume): THREE.BufferGeometry {
  const pos: number[] = []
  const push = (p: Vec, z: number) => pos.push(p[0], p[1], z)
  for (const poly of v.footprint) {
    const contour = poly[0].map((p) => new THREE.Vector2(p[0], p[1]))
    const holes = poly.slice(1).map((h) => h.map((p) => new THREE.Vector2(p[0], p[1])))
    const all: Vec[] = poly.flat()
    for (const face of THREE.ShapeUtils.triangulateShape(contour, holes)) {
      const tris: [Vec, Vec, Vec][] = []
      subdivide([all[face[0]], all[face[1]], all[face[2]]], tris)
      for (const t of tris) for (const p of t) push(p, v.heightAt(p))
    }
    for (const ring of poly as Ring[]) {
      ring.forEach((a, i) => {
        const pts = steps(a, ring[(i + 1) % ring.length])
        for (let k = 0; k < pts.length - 1; k++) {
          const [p, q] = [pts[k], pts[k + 1]]
          const [hp, hq] = [v.heightAt(p), v.heightAt(q)]
          push(p, 0); push(q, 0); push(q, hq)
          push(p, 0); push(q, hq); push(p, hp)
        }
      })
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.computeVertexNormals()
  return g
}

/** MapLibre custom layer drawing translucent envelope volumes in a plot-centred metric frame. */
export class EnvelopeLayer implements CustomLayerInterface {
  id = 'envelope'
  type = 'custom' as const
  renderingMode = '3d' as const
  private map?: MapLibreMap
  private renderer?: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera = new THREE.Camera()
  private group = new THREE.Group()
  private origin: LngLat | null = null

  onAdd(map: MapLibreMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map
    this.scene.add(new THREE.AmbientLight(0xffffff, 1.6))
    const sun = new THREE.DirectionalLight(0xffffff, 1.4)
    sun.position.set(-0.5, -1, 2)
    this.scene.add(sun, this.group)
    this.renderer = new THREE.WebGLRenderer({ canvas: map.getCanvas(), context: gl, antialias: true })
    this.renderer.autoClear = false
  }

  onRemove() {
    this.clear()
    this.renderer?.dispose()
  }

  private clear() {
    for (const child of [...this.group.children]) {
      this.group.remove(child)
      const obj = child as THREE.Mesh
      obj.geometry?.dispose()
      ;(obj.material as THREE.Material | undefined)?.dispose()
    }
  }

  setVolumes(origin: LngLat | null, volumes: EnvelopeVolume[], opacity: number) {
    this.clear()
    this.origin = origin
    for (const v of volumes) {
      const geometry = volumeGeometry(v)
      const color = new THREE.Color(v.color)
      this.group.add(new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({
        color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide,
      })))
      this.group.add(new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 25), new THREE.LineBasicMaterial({ color, transparent: true, opacity: Math.min(1, opacity * 3) })))
    }
    this.map?.triggerRepaint()
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (!this.origin || !this.renderer) return
    const merc = MercatorCoordinate.fromLngLat(this.origin, 0)
    const s = merc.meterInMercatorCoordinateUnits()
    // Local frame is x east, y north, z up; mercator y grows southwards
    const model = new THREE.Matrix4().makeTranslation(merc.x, merc.y, merc.z).scale(new THREE.Vector3(s, -s, s))
    this.camera.projectionMatrix = new THREE.Matrix4().fromArray(args.defaultProjectionData.mainMatrix).multiply(model)
    this.renderer.resetState()
    this.renderer.render(this.scene, this.camera)
  }
}
