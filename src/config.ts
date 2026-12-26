/* Repository coordinates.
   - APP_REPO (public): source code and the encrypted access file. No personal data.
   - DATA_REPO (private): one encrypted file with the whole calendar. */

export const GITHUB_OWNER = 'rgbarco99'
export const APP_REPO = 'vacaciones'
export const DATA_REPO = 'vacaciones-data'
export const BRANCH = 'main'

/** Vite copies public/ into the build, so Pages serves it at <base>/config/auth.json */
export const AUTH_SOURCE_PATH = 'public/config/auth.json'
export const AUTH_URL = `${import.meta.env.BASE_URL}config/auth.json`
export const DATA_PATH = 'data/vacaciones.enc.json'

export const MIN_PASSWORD_LENGTH = 12
