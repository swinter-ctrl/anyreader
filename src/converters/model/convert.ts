import * as THREE from 'three'
import { ReaderError } from '../../core/types'
import { result } from '../../convert/files'
import { num } from '../../convert/options'
import type { Run } from '../../convert/types'
import { parse, Z_UP } from '../../viewers/model/parse'

export const run: Run = async (job) => {
  const out: File[] = []
  for (const [i, file] of job.files.entries()) {
    job.signal.throwIfAborted()
    const model = await parse(file, job.exts[i])
    const root = new THREE.Group()
    // Turn the model when one format points Z up and the other Y up
    const from = Z_UP.includes(job.exts[i]), to = Z_UP.includes(job.to)
    if (from !== to) root.rotation.x = from ? -Math.PI / 2 : Math.PI / 2
    root.scale.setScalar((num(job.values, 'scale') || 100) / 100)
    root.add(model)
    root.updateMatrixWorld(true)
    let shapes = 0
    model.traverse((o) => { if (o instanceof THREE.Mesh || o instanceof THREE.Points) shapes++ })
    if (!shapes) throw new ReaderError('This 3D file has no shapes in it.')
    out.push(result(await save(root, job.to), file.name, job.to))
    model.traverse((o) => (o as THREE.Mesh).geometry?.dispose())
    job.progress((i + 1) / job.files.length)
  }
  return out
}

async function save(root: THREE.Object3D, to: string): Promise<Blob> {
  switch (to) {
    case 'stl': return new Blob([new (await import('three/addons/exporters/STLExporter.js')).STLExporter().parse(root, { binary: true }) as unknown as DataView<ArrayBuffer>])
    case 'obj': return new Blob([new (await import('three/addons/exporters/OBJExporter.js')).OBJExporter().parse(root)])
    case 'ply': return new Blob([new (await import('three/addons/exporters/PLYExporter.js')).PLYExporter().parse(root, () => {}, { binary: true }) as unknown as ArrayBuffer])
    case 'glb': return new Blob([(await new (await import('three/addons/exporters/GLTFExporter.js')).GLTFExporter().parseAsync(root, { binary: true })) as ArrayBuffer])
  }
  throw new Error(`no exporter for .${to}`)
}
