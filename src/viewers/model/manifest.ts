import { defineViewer } from '../../core/types'

export default defineViewer({
  id: 'model',
  name: '3D model',
  group: '3D models',
  icon: 'box',
  description: 'Orbit, zoom and wireframe, with size and triangle count.',
  extensions: ['stl', 'obj', 'ply', 'gltf', 'glb', '3mf', 'fbx', 'dae', 'usdz', '3ds', 'wrl', 'vox'],
  load: () => import('./viewer'),
})
