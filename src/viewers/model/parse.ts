import * as THREE from 'three'
import { readText } from '../../core/text'
import { ReaderError } from '../../core/types'

const material = () => new THREE.MeshStandardMaterial({ color: 0xb9c2c7, roughness: 0.65, metalness: 0.05, side: THREE.DoubleSide })

/** Loads any supported 3D file. */
export async function parse(file: File, ext: string): Promise<THREE.Object3D> {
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

/** Printing formats point Z up; three.js and the others point Y up. */
export const Z_UP = ['stl', '3mf', 'ply']
