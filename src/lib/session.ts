/* Who is in. States:
     loading   reading the access file
     setup     the app has never been configured
     locked    needs the password (or the recovery code)
     open      master key in memory
     demo      sample data, nothing is saved */

import { computed, ref, shallowRef } from 'vue'
import { APP_REPO, AUTH_SOURCE_PATH, AUTH_URL, BRANCH, DATA_REPO, GITHUB_OWNER } from '../config'
import {
  importMasterKey, newMasterKeyBytes, newRecoveryCode, normalizeRecoveryCode, open, seal, unwrapMasterKey, wrapMasterKey,
  type Sealed, type WrappedKey,
} from './crypto'
import { GitHubClient } from './github'
import { idbDelete, idbGet, idbSet } from './idb'

/** Public file: useless without the password or the recovery code. */
export interface AuthFile {
  v: 1
  byPassword: WrappedKey
  byRecovery: WrappedKey
  token: Sealed
  tokenExpires: string | null
  updated: number
}

export type SessionState = 'loading' | 'setup' | 'locked' | 'open' | 'demo'

const KEY_REMEMBERED = 'master-key'
const KEY_PENDING_AUTH = 'auth-pending' // just published, while Pages redeploys

const sState = ref<SessionState>('loading')
const oAuth = shallowRef<AuthFile | null>(null)
const oMasterKey = shallowRef<CryptoKey | null>(null)
const oClient = shallowRef<GitHubClient | null>(null)
const bUnreachable = ref(false)

const isAuthFile = (vValue: unknown): vValue is AuthFile =>
  typeof vValue === 'object' && vValue !== null && 'byPassword' in vValue && 'token' in vValue

const readAuth = async (oResponse: Response): Promise<AuthFile | null> => {
  const vBody: unknown = oResponse.ok ? await oResponse.json().catch(() => null) : null
  return isAuthFile(vBody) ? vBody : null
}

async function loadAuthFile(): Promise<void> {
  let oRemote: AuthFile | null = null
  bUnreachable.value = false
  try {
    oRemote = await readAuth(await fetch(`${AUTH_URL}?t=${Date.now()}`, { cache: 'no-store' }))
    if (!oRemote) {
      // Pages may be late or badly published. The repository has the last word: only if the file
      // is not there either has the app never been set up
      const oResponse = await fetch(`https://api.github.com/repos/${GITHUB_OWNER}/${APP_REPO}/contents/${AUTH_SOURCE_PATH}?ref=${BRANCH}`, { cache: 'no-store', headers: { Accept: 'application/vnd.github.raw+json' } })
      oRemote = await readAuth(oResponse)
      bUnreachable.value = !oRemote && oResponse.status !== 404
    }
  } catch {
    bUnreachable.value = true
  }
  const oPending = await idbGet<AuthFile>(KEY_PENDING_AUTH)
  oAuth.value = oPending && oPending.updated > (oRemote?.updated ?? 0) ? oPending : oRemote
}

async function openWith(aRawKey: Uint8Array<ArrayBuffer>, bRemember: boolean): Promise<void> {
  const oKey = await importMasterKey(aRawKey)
  await enter(oKey)
  if (bRemember) await idbSet(KEY_REMEMBERED, oKey)
}

async function enter(oKey: CryptoKey): Promise<void> {
  if (!oAuth.value) throw new Error('Falta el fichero de acceso.')
  const sToken = await open(oKey, oAuth.value.token)
  oMasterKey.value = oKey
  oClient.value = new GitHubClient(sToken)
  sState.value = 'open'
}

/** First thing on load. A remembered device goes straight in, even offline. */
async function start(): Promise<void> {
  if (new URLSearchParams(location.search).has('demo')) {
    sState.value = 'demo'
    return
  }
  await loadAuthFile()
  if (!oAuth.value) {
    sState.value = bUnreachable.value ? 'locked' : 'setup'
    return
  }
  const oRemembered = await idbGet<CryptoKey>(KEY_REMEMBERED)
  if (oRemembered) {
    try {
      await enter(oRemembered)
      // Kept so the app also opens without network next time
      await idbSet(KEY_PENDING_AUTH, oAuth.value)
      return
    } catch {
      await idbDelete(KEY_REMEMBERED)
    }
  }
  sState.value = 'locked'
}

async function login(sPassword: string, bRemember: boolean): Promise<boolean> {
  if (!oAuth.value) await loadAuthFile()
  if (!oAuth.value) throw new Error('Sin conexión: la primera vez en este dispositivo hace falta internet.')
  const aRawKey = await unwrapMasterKey(oAuth.value.byPassword, sPassword)
  if (!aRawKey) return false
  await openWith(aRawKey, bRemember)
  return true
}

async function publish(oFile: AuthFile, oUsing: GitHubClient, sMessage: string): Promise<void> {
  const oCurrent = await oUsing.readFile(APP_REPO, AUTH_SOURCE_PATH)
  await oUsing.writeFile(APP_REPO, AUTH_SOURCE_PATH, `${JSON.stringify(oFile, null, 2)}\n`, oCurrent?.sha ?? null, sMessage)
  await idbSet(KEY_PENDING_AUTH, oFile)
  oAuth.value = oFile
}

const checkToken = async (sToken: string): Promise<GitHubClient> => {
  const oNewClient = new GitHubClient(sToken)
  await oNewClient.assertWriteAccess(DATA_REPO, true)
  await oNewClient.assertWriteAccess(APP_REPO)
  return oNewClient
}

/** First run. Returns the recovery code: it is shown once and stored nowhere.
    The session does not open until the caller confirms the code was kept. */
async function setup(sPassword: string, sToken: string, sTokenExpires: string | null): Promise<{ sCode: string; fnEnter: () => Promise<void> }> {
  const oNewClient = await checkToken(sToken)
  // A second set-up would replace the key, and what was saved with the first could never be read again
  const oExisting = await oNewClient.readFile(APP_REPO, AUTH_SOURCE_PATH)
  if (oExisting) {
    oAuth.value = JSON.parse(oExisting.text) as AuthFile
    sState.value = 'locked'
    throw new Error('Ya habías puesto una contraseña. Entra con ella.')
  }
  const aRawKey = newMasterKeyBytes()
  const oKey = await importMasterKey(aRawKey)
  const sCode = newRecoveryCode()
  await publish(
    {
      v: 1,
      byPassword: await wrapMasterKey(aRawKey, sPassword),
      byRecovery: await wrapMasterKey(aRawKey, sCode),
      token: await seal(oKey, sToken),
      tokenExpires: oNewClient.sTokenExpires?.slice(0, 10) ?? sTokenExpires,
      updated: Date.now(),
    },
    oNewClient,
    'Acceso cifrado',
  )
  return { sCode, fnEnter: () => openWith(aRawKey, true) }
}

/** Unlocks with whichever secret is given and sets a new password. */
async function changePassword(oFrom: { password: string } | { code: string }, sNewPassword: string): Promise<boolean> {
  if (!oAuth.value) return false
  const aRawKey =
    'code' in oFrom
      ? await unwrapMasterKey(oAuth.value.byRecovery, normalizeRecoveryCode(oFrom.code))
      : await unwrapMasterKey(oAuth.value.byPassword, oFrom.password)
  if (!aRawKey) return false
  if (!oClient.value) await openWith(aRawKey, true)
  await publish(
    { ...oAuth.value, byPassword: await wrapMasterKey(aRawKey, sNewPassword), updated: Date.now() },
    oClient.value as unknown as GitHubClient,
    'Cambio de contraseña',
  )
  return true
}

async function newCode(sPassword: string): Promise<string | null> {
  if (!oAuth.value || !oClient.value) return null
  const aRawKey = await unwrapMasterKey(oAuth.value.byPassword, sPassword)
  if (!aRawKey) return null
  const sCode = newRecoveryCode()
  await publish({ ...oAuth.value, byRecovery: await wrapMasterKey(aRawKey, sCode), updated: Date.now() }, oClient.value, 'Código de recuperación nuevo')
  return sCode
}

async function replaceToken(sToken: string, sTokenExpires: string | null): Promise<void> {
  if (!oAuth.value || !oMasterKey.value) throw new Error('No hay sesión abierta.')
  const oNewClient = await checkToken(sToken)
  await publish(
    {
      ...oAuth.value,
      token: await seal(oMasterKey.value, sToken),
      tokenExpires: oNewClient.sTokenExpires?.slice(0, 10) ?? sTokenExpires,
      updated: Date.now(),
    },
    oNewClient,
    'Token de GitHub nuevo',
  )
  oClient.value = oNewClient
}

async function logout(): Promise<void> {
  await idbDelete(KEY_REMEMBERED)
  oMasterKey.value = null
  oClient.value = null
  sState.value = 'locked'
}

const enterDemo = (): void => {
  sState.value = 'demo'
}
const leaveDemo = (): void => {
  sState.value = 'loading'
  history.replaceState(null, '', location.pathname)
  void start()
}

/** Whole days until the token stops working, or null if unknown. */
const iTokenDaysLeft = computed<number | null>(() => {
  const sExpires = oClient.value?.sTokenExpires?.slice(0, 10) ?? oAuth.value?.tokenExpires
  if (!sExpires) return null
  const iTime = new Date(sExpires).getTime()
  return Number.isNaN(iTime) ? null : Math.ceil((iTime - Date.now()) / 86_400_000)
})

export const session = {
  sState, oAuth, oMasterKey, oClient, bUnreachable, iTokenDaysLeft,
  start, login, setup, changePassword, newCode, replaceToken, logout, enterDemo, leaveDemo,
}
