import { storage } from '@bcbp-solutions-fzc-llc/frontend-sdk/storage'
import { APP_ID } from '../../shared/constants/app'

const APP_THEME_KEY = 'appTheme'

/** The theme the user chose before, for the standalone page only. Inside the shell the shell owns the theme. */
export function readStoredAppTheme(): string {
  return storage(APP_ID).get<string>(APP_THEME_KEY) ?? 'light'
}

export function showAppTheme(themeId: string): void {
  document.documentElement.dataset.theme = themeId
}
