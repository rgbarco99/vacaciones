/* Encryption with the native Web Crypto API.

   One random 256-bit master key encrypts everything (the data and the GitHub token).
   That key is never stored in the clear: auth.json holds it wrapped twice, once with
   the password and once with a recovery code. So:
     - changing the password only re-wraps the key, the data stays as it is;
     - losing the password is not losing the data, as long as the code was kept;
     - with neither of them there is no way in, not even for GitHub. */

const PBKDF2_ITERATIONS = 600_000
/* Crockford alphabet: no I, L, O or U, so nobody confuses them with 1, 0 or V */
const CODE_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'
const CODE_LENGTH = 32 // 160 bits

export interface Sealed {
  iv: string
  data: string
}
export interface WrappedKey extends Sealed {
  salt: string
  iterations: number
}

type Bytes = Uint8Array<ArrayBuffer>

export const toB64 = (oBuffer: ArrayBuffer | Bytes): string => {
  const aBytes = oBuffer instanceof Uint8Array ? oBuffer : new Uint8Array(oBuffer)
  let sBinary = ''
  // Chunked to avoid call-stack limits on large inputs
  for (let iOffset = 0; iOffset < aBytes.length; iOffset += 0x8000) {
    sBinary += String.fromCharCode(...aBytes.subarray(iOffset, iOffset + 0x8000))
  }
  return btoa(sBinary)
}
export const fromB64 = (sBase64: string): Bytes => Uint8Array.from(atob(sBase64), (sChar) => sChar.charCodeAt(0))

const randomBytes = (iLength: number): Bytes => crypto.getRandomValues(new Uint8Array(iLength))

/** Non-extractable: the browser can use the key but no script can read it back. */
export const importMasterKey = (aRaw: Bytes): Promise<CryptoKey> =>
  crypto.subtle.importKey('raw', aRaw, 'AES-GCM', false, ['encrypt', 'decrypt'])

export const newMasterKeyBytes = (): Bytes => randomBytes(32)

async function deriveWrappingKey(sSecret: string, aSalt: Bytes, iIterations: number): Promise<CryptoKey> {
  const oSecretKey = await crypto.subtle.importKey('raw', new TextEncoder().encode(sSecret), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: aSalt, iterations: iIterations, hash: 'SHA-256' },
    oSecretKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

export async function wrapMasterKey(aMasterKey: Bytes, sSecret: string): Promise<WrappedKey> {
  const aSalt = randomBytes(16)
  const aIv = randomBytes(12)
  const oKey = await deriveWrappingKey(sSecret, aSalt, PBKDF2_ITERATIONS)
  const oCipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: aIv }, oKey, aMasterKey)
  return { salt: toB64(aSalt), iv: toB64(aIv), data: toB64(oCipher), iterations: PBKDF2_ITERATIONS }
}

/** null when the secret is wrong: AES-GCM is authenticated, a bad key never yields garbage. */
export async function unwrapMasterKey(oWrapped: WrappedKey, sSecret: string): Promise<Bytes | null> {
  const oKey = await deriveWrappingKey(sSecret, fromB64(oWrapped.salt), oWrapped.iterations)
  try {
    return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(oWrapped.iv) }, oKey, fromB64(oWrapped.data)))
  } catch {
    return null
  }
}

export async function seal(oKey: CryptoKey, sPlain: string): Promise<Sealed> {
  const aIv = randomBytes(12)
  const oCipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: aIv }, oKey, new TextEncoder().encode(sPlain))
  return { iv: toB64(aIv), data: toB64(oCipher) }
}

export async function open(oKey: CryptoKey, oSealed: Sealed): Promise<string> {
  const oPlain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(oSealed.iv) }, oKey, fromB64(oSealed.data))
  return new TextDecoder().decode(oPlain)
}

/** Groups of four, easy to copy by hand. 32 symbols divide 256 exactly: no bias. */
export const newRecoveryCode = (): string =>
  [...randomBytes(CODE_LENGTH)]
    .map((iByte) => CODE_ALPHABET[iByte % CODE_ALPHABET.length])
    .join('')
    .replace(/(.{4})(?=.)/g, '$1-')

/** Tolerates lower case, spaces, missing dashes and the usual lookalikes. */
export const normalizeRecoveryCode = (sTyped: string): string =>
  sTyped
    .toUpperCase()
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1')
    .replace(/[^0-9A-Z]/g, '')
    .replace(/(.{4})(?=.)/g, '$1-')
