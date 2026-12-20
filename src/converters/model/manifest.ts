import { defineConverter } from '../../convert/types'

const TO = ['stl', 'obj', 'ply', 'glb']

export default defineConverter({
  id: 'model',
  name: '3D models',
  description: 'STL, OBJ, PLY, GLB, 3MF, FBX and more to STL, OBJ, PLY or GLB, at any scale.',
  from: ['stl', 'obj', 'ply', 'gltf', 'glb', '3mf', 'fbx', 'dae', 'usdz', '3ds', 'wrl', 'vox'],
  to: TO,
  notes: { stl: 'Holds the shape only, for 3D printing.', obj: 'Holds the shape only.', ply: 'Holds the shape only.', glb: 'Keeps colours and textures.' },
  options: [{ id: 'scale', label: 'Scale', kind: 'number', default: 100, min: 0.01, max: 100000, unit: '%', hint: 'Inches to millimetres is 2540.' }],
  load: () => import('./convert'),
})
