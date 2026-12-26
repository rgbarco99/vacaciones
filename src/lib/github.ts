/* The three calls this app needs from the GitHub REST API. Each save is one commit.
   Writes carry the version (sha) they were built on: if another device saved in
   between, GitHub refuses and we get a ConflictError instead of overwriting it. */

import { fromB64, toB64 } from './crypto'
import { BRANCH, GITHUB_OWNER } from '../config'

const API_ROOT = 'https://api.github.com'

export class GitHubError extends Error {
  iStatus: number
  constructor(sMessage: string, iStatus: number) {
    super(sMessage)
    this.name = 'GitHubError'
    this.iStatus = iStatus
  }
}
export class ConflictError extends GitHubError {
  constructor() {
    super('Otro dispositivo ha guardado mientras tanto.', 409)
    this.name = 'ConflictError'
  }
}

export interface RemoteFile {
  text: string
  sha: string
}

export class GitHubClient {
  private sToken: string
  private mEtags = new Map<string, { sEtag: string; oFile: RemoteFile }>()
  /** Date the token stops working, when GitHub lets the browser read it. */
  sTokenExpires: string | null = null

  constructor(sToken: string) {
    this.sToken = sToken
  }

  private async request(sPath: string, oInit: RequestInit = {}, mHeaders: Record<string, string> = {}): Promise<Response> {
    const oResponse = await fetch(API_ROOT + sPath, {
      ...oInit,
      cache: 'no-store',
      headers: {
        Authorization: `Bearer ${this.sToken}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        ...mHeaders,
      },
    })
    this.sTokenExpires = oResponse.headers.get('github-authentication-token-expiration') ?? this.sTokenExpires
    return oResponse
  }

  /** Explains in plain words why the token cannot write to a repo. */
  async assertWriteAccess(sRepo: string, bPrivate = false): Promise<void> {
    const oResponse = await this.request(`/repos/${GITHUB_OWNER}/${sRepo}`)
    if (oResponse.status === 401) throw new GitHubError('El token no es válido o está revocado.', 401)
    if (oResponse.status === 404) throw new GitHubError(`El token no ve el repositorio ${sRepo}. Añádelo en «Only select repositories».`, 404)
    if (!oResponse.ok) throw await toError(oResponse)
    const oRepo = (await oResponse.json()) as { permissions?: { push?: boolean }; private?: boolean }
    if (!oRepo.permissions?.push) {
      throw new GitHubError(`El token puede leer ${sRepo}, pero no escribir. Pon Contents en «Read and write».`, 403)
    }
    if (bPrivate && oRepo.private === false) {
      throw new GitHubError(`${sRepo} es público. Ponlo en privado en GitHub, en Settings, General, Danger Zone, y vuelve a probar.`, 403)
    }
  }

  /** null when the file does not exist. An unchanged file costs one empty answer. */
  async readFile(sRepo: string, sPath: string): Promise<RemoteFile | null> {
    const sUrl = `/repos/${GITHUB_OWNER}/${sRepo}/contents/${sPath}?ref=${BRANCH}`
    const oKnown = this.mEtags.get(sUrl)
    const oResponse = await this.request(sUrl, {}, oKnown ? { 'If-None-Match': oKnown.sEtag } : {})
    if (oResponse.status === 304 && oKnown) return oKnown.oFile
    if (oResponse.status === 404) return null
    if (!oResponse.ok) throw await toError(oResponse)
    const oBody = (await oResponse.json()) as { content: string; sha: string }
    const oFile = { text: new TextDecoder().decode(fromB64(oBody.content.replace(/\n/g, ''))), sha: oBody.sha }
    const sEtag = oResponse.headers.get('etag')
    if (sEtag) this.mEtags.set(sUrl, { sEtag, oFile })
    return oFile
  }

  /** Returns the new version of the file. sSha is the version it replaces, null to create it. */
  async writeFile(sRepo: string, sPath: string, sText: string, sSha: string | null, sMessage: string): Promise<string> {
    const oResponse = await this.request(`/repos/${GITHUB_OWNER}/${sRepo}/contents/${sPath}`, {
      method: 'PUT',
      body: JSON.stringify({
        message: sMessage,
        content: toB64(new TextEncoder().encode(sText)),
        branch: BRANCH,
        ...(sSha ? { sha: sSha } : {}),
      }),
    })
    // 422: the file exists and we thought it did not
    if (oResponse.status === 409 || oResponse.status === 422) throw new ConflictError()
    if (!oResponse.ok) throw await toError(oResponse)
    const oBody = (await oResponse.json()) as { content: { sha: string } }
    return oBody.content.sha
  }
}

async function toError(oResponse: Response): Promise<GitHubError> {
  if (oResponse.status === 401) return new GitHubError('El token de GitHub ha caducado o está revocado. Cámbialo en Ajustes.', 401)
  let sDetail = ''
  try {
    sDetail = ((await oResponse.json()) as { message?: string }).message ?? ''
  } catch {
    /* the body was not JSON */
  }
  return new GitHubError(`GitHub respondió ${oResponse.status}${sDetail ? `: ${sDetail}` : ''}`, oResponse.status)
}
