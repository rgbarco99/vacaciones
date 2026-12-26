/* Repository coordinates. They come from the repository that builds the app (vite.config.ts),
   so a fork works with the account of its owner without touching the code.
   - APP_REPO (public): source code and the encrypted access file. No personal data.
   - DATA_REPO (private): one encrypted file with the whole calendar. */

export const [GITHUB_OWNER, APP_REPO] = __REPOSITORY__.split('/')
export const DATA_REPO = `${APP_REPO}-data`
export const BRANCH = 'main'

/** Each owner has a file of their own: a fork starts from scratch, and bringing the news of
    the original never mixes one access with the other. */
const AUTH_FILE = GITHUB_OWNER.toLowerCase() === 'rgbarco99' ? 'auth.json' : `auth-${GITHUB_OWNER.toLowerCase()}.json`
/** Vite copies public/ into the build, so Pages serves it at <base>/config/ */
export const AUTH_SOURCE_PATH = `public/config/${AUTH_FILE}`
export const AUTH_URL = `${import.meta.env.BASE_URL}config/${AUTH_FILE}`
export const DATA_PATH = 'data/vacaciones.enc.json'

export const MIN_PASSWORD_LENGTH = 12
