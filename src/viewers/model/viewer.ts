import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { readText } from '../../core/text'
import { ReaderError, type Mount } from '../../core/types'
import { h } from '../../ui/dom'

const material = () => new THREE.MeshStandardMaterial({ color: 0xb9c2c7, roughness: 0.65, metalness: 0.05, side: THREE.DoubleSide })

async function parse(file: File, ext: string): Promise<THREE.Object3D> {
  const buffer = () => file.arrayBuffer()
  const solid = (g: THREE.BufferGeometry) => {
    // Many programs write STL normals as zeros, which would render black
    if (!g.attributes.normal || ext === 'stl') g.computeVertexNormals()
    const m = material()
    if (g.attributes.color) { m.vertexColors = true; m.color.set(0xffffff) }
    return g.index || ext === 'stl' ? new THREE.Mesh(g, m) : new THREE.Points(g, new THREE.PointsMaterial({ size: 2, sizeAttenuation: false, vertexColors: m.vertexColors, color: m.color }))
  }
  switch (ext) {
    case 'stl': return solid(new (await import('three/addons/loaders/STLLoader.js')).STLLoader().parse(await buffer()))
    case 'ply': return solid(new (await import('three/addons/loaders/PLYLoader.js')).PLYLoader().parse(await buffer()))
    case 'obj': {
      const o = new (await import('three/addons/loaders/OBJLoader.js')).OBJLoader().parse(await readText(file))
      o.traverse((c) => { if (c instanceof THREE.Mesh) c.material = material() })
      return o
    }
    case 'gltf':
    case 'glb':
      try {
        return (await new (await import('three/addons/loaders/GLTFLoader.js')).GLTFLoader().parseAsync(await buffer(), '')).scene
      } catch (e) {
        if (/Failed to load|buffer/i.test(String(e))) throw new ReaderError('This model keeps its data in separate files.', 'Export it as a single .glb file, then open that.')
        throw e
      }
    case '3mf': return new (await import('three/addons/loaders/3MFLoader.js')).ThreeMFLoader().parse(await buffer())
    case 'fbx': return new (await import('three/addons/loaders/FBXLoader.js')).FBXLoader().parse(await buffer(), '')
    case 'dae': return new (await import('three/addons/loaders/ColladaLoader.js')).ColladaLoader().parse(await readText(file), '')!.scene
    case '3ds': return new (await import('three/addons/loaders/TDSLoader.js')).TDSLoader().parse(await buffer(), '')
    case 'wrl': return new (await import('three/addons/loaders/VRMLLoader.js')).VRMLLoader().parse(await readText(file), '')
    case 'usdz': return new (await import('three/addons/loaders/USDLoader.js')).USDLoader().parse(await buffer())
    case 'vox': {
      const { VOXLoader } = await import('three/addons/loaders/VOXLoader.js')
      return (new VOXLoader().parse(await buffer()) as unknown as { scene: THREE.Object3D }).scene
    }
  }
  throw new Error(`no loader for .${ext}`)
}

export const mount: Mount = async (ctx) => {
  const model = await parse(ctx.file, ctx.ext)
  if (ctx.signal.aborted) return
  // Printing formats point Z up; three.js points Y up
  if (['stl', '3mf', 'ply'].includes(ctx.ext)) model.rotation.x = -Math.PI / 2
  model.updateMatrixWorld(true)
  const bounds = new THREE.Box3().setFromObject(model)
  if (bounds.isEmpty()) throw new ReaderError('This 3D file has no shapes in it.')
  const size = bounds.getSize(new THREE.Vector3()), centre = bounds.getCenter(new THREE.Vector3())
  const radius = size.length() / 2 || 1

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  const canvas = renderer.domElement
  Object.assign(canvas.style, { display: 'block', position: 'absolute', inset: '0', outline: 'none' })
  canvas.setAttribute('aria-label', `3D view of ${ctx.file.name}`)
  ctx.root.append(h('div', { style: 'position:absolute;inset:0;overflow:hidden' }, canvas))

  const scene = new THREE.Scene()
  scene.add(model, new THREE.HemisphereLight(0xffffff, 0x8a9298, 1.8))
  const camera = new THREE.PerspectiveCamera(40, 1, radius / 100, radius * 100)
  const key = new THREE.DirectionalLight(0xffffff, 2.2)
  key.position.set(0.6, 1, 0.8)
  camera.add(key)
  scene.add(camera)
  const controls = new OrbitControls(camera, canvas)
  const draw = () => renderer.render(scene, camera)
  controls.addEventListener('change', draw)

  function home() {
    camera.position.copy(centre).add(new THREE.Vector3(1, 0.7, 1.3).normalize().multiplyScalar((radius / Math.sin(Math.PI / 9)) * 1.05 / Math.min(1, camera.aspect)))
    controls.target.copy(centre)
    controls.update()
    draw()
  }

  let triangles = 0, wire = false
  const materials = new Set<THREE.Material>()
  model.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      const g = o.geometry as THREE.BufferGeometry
      triangles += (g.index?.count ?? g.attributes.position?.count ?? 0) / 3
    }
    const m = (o as THREE.Mesh).material
    for (const x of Array.isArray(m) ? m : m ? [m] : []) materials.add(x)
  })
  const n = (x: number) => Number(x.toPrecision(4)).toLocaleString()
  const printed = ['stl', '3mf', 'ply'].includes(ctx.ext)
  ctx.toolbar.text(`${n(size.x)} × ${n(printed ? size.z : size.y)} × ${n(printed ? size.y : size.z)}, ${Math.round(triangles).toLocaleString()} triangles`)
  const b = ctx.toolbar.button('box', 'Wireframe (W)', toggleWire)
  ctx.toolbar.button('fullscreen', 'Reset view (0)', home)
  function toggleWire() {
    wire = !wire
    for (const m of materials) if ('wireframe' in m) m.wireframe = wire
    b.setActive(wire)
    draw()
  }
  ctx.onKey((e) => {
    if (e.key === 'w') { toggleWire(); return true }
    if (e.key === '0') { home(); return true }
  })

  let first = true
  const ro = new ResizeObserver(() => {
    const { clientWidth: w, clientHeight: ht } = ctx.root
    if (!w || !ht) return
    renderer.setSize(w, ht)
    camera.aspect = w / ht
    camera.updateProjectionMatrix()
    if (first) { first = false; home() } else draw()
  })
  ro.observe(ctx.root)
  // Textures may finish loading after the first frame
  const late = setTimeout(draw, 600)
  ctx.onClose(() => {
    clearTimeout(late)
    ro.disconnect()
    controls.dispose()
    model.traverse((o) => (o as THREE.Mesh).geometry?.dispose())
    materials.forEach((m) => m.dispose())
    renderer.dispose()
    renderer.forceContextLoss()
  })
}
