/**
 * Decodes text by BOM, then strict UTF-8, then Windows-1252, which never fails.
 * Set partial when the bytes are the start of a longer file: the cut may fall inside a character.
 */
export function decodeText(bytes: Uint8Array, partial = false): { text: string; encoding: string } {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return { text: new TextDecoder('utf-16le').decode(bytes), encoding: 'UTF-16 LE' }
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return { text: new TextDecoder('utf-16be').decode(bytes), encoding: 'UTF-16 BE' }
  try {
    return { text: new TextDecoder('utf-8', { fatal: true }).decode(bytes, { stream: partial }), encoding: 'UTF-8' }
  } catch {
    return { text: new TextDecoder('windows-1252').decode(bytes), encoding: 'Windows-1252' }
  }
}

export const readText = async (blob: Blob) => decodeText(new Uint8Array(await blob.arrayBuffer())).text
