// All keys stay in the client. Each wrap and the payload are tied to a record and revision.
export type ProtectedContent = { note: string; file?: { name: string; bytes: string } }
export type Sealed = { version: number; unlock: string; backup: string; payload: string; proof: string }
const random = () => crypto.getRandomValues(new Uint8Array(32))
export function encode(data: Uint8Array) {
  let s = ''
  for (let i = 0; i < data.length; i += 8192) s += String.fromCharCode(...data.subarray(i, i + 8192))
  return btoa(s)
}
export const decode = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
const bytes = (text: string) => new TextEncoder().encode(text)
export const fingerprint = async (value: string) =>
  encode(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes(value))))
async function cipher(
  key: Uint8Array<ArrayBuffer>,
  context: string,
  input: Uint8Array<ArrayBuffer>,
  open = false,
) {
  const k = await crypto.subtle.importKey('raw', key, 'AES-GCM', false, ['encrypt', 'decrypt'])
  const iv = open ? input.slice(0, 12) : crypto.getRandomValues(new Uint8Array(12))
  const algorithm = { name: 'AES-GCM', iv, additionalData: bytes(context) }
  if (open) return new Uint8Array(await crypto.subtle.decrypt(algorithm, k, input.slice(12)))
  const data = await crypto.subtle.encrypt(algorithm, k, input)
  const result = new Uint8Array(data.byteLength + 12)
  result.set(iv)
  result.set(new Uint8Array(data), 12)
  return result
}
export async function seal(id: string, version: number, content: ProtectedContent) {
  const prefix = JSON.stringify(['st-1', id, version])
  const key = random(),
    backup = random(),
    contentKey = random(),
    token = encode(random())
  const doc: Sealed = {
    version,
    proof: await fingerprint(token),
    unlock: encode(await cipher(key, prefix + 'unlock', contentKey)),
    backup: encode(await cipher(backup, prefix + 'backup', contentKey)),
    payload: encode(
      await cipher(contentKey, prefix + 'payload', bytes(JSON.stringify({ content, token }))),
    ),
  }
  return { doc, key: encode(key), backup: encode(backup) }
}
export async function unseal(id: string, doc: Sealed, secret: string) {
  const prefix = JSON.stringify(['st-1', id, doc.version])
  const key = decode(secret.trim())
  const contentKey = await cipher(key, prefix + 'unlock', decode(doc.unlock), true).catch(() =>
    cipher(key, prefix + 'backup', decode(doc.backup), true),
  )
  const data = await cipher(contentKey, prefix + 'payload', decode(doc.payload), true)
  const result = JSON.parse(new TextDecoder().decode(data)) as {
    content: ProtectedContent
    token: string
  }
  if ((await fingerprint(result.token)) !== doc.proof) throw Error('Verification failed')
  return result
}
