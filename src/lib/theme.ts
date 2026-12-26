import { ref } from 'vue'

export type Theme = 'auto' | 'light' | 'dark'
const KEY = 'vacaciones:theme'

const read = (): Theme => {
  try {
    const sSaved = localStorage.getItem(KEY)
    return sSaved === 'light' || sSaved === 'dark' ? sSaved : 'auto'
  } catch {
    return 'auto'
  }
}
export const sTheme = ref<Theme>('auto')

export const applyTheme = (sNew: Theme): void => {
  sTheme.value = sNew
  if (sNew === 'auto') delete document.documentElement.dataset.theme
  else document.documentElement.dataset.theme = sNew
  try {
    localStorage.setItem(KEY, sNew)
  } catch {
    /* private window: it lasts until it closes */
  }
}
export const startTheme = (): void => applyTheme(read())
