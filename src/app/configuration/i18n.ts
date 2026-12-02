import { registerNamespace } from '@bcbp-solutions-fzc-llc/frontend-sdk/i18n'
import { APP_ID } from '../../shared/constants/app'
import en from './locales/en.json'
import enEditor from './locales/en/editor.json'
import enConnectors from './locales/en/connectors.json'
import enDetail from './locales/en/detail.json'
import enStarters from './locales/en/starters.json'
import enModules from './locales/en/modules.json'
import enList from './locales/en/list.json'

// Chrome strings are in en.json; each screen's strings are in en/<screen>.json under the screen's prefix (LLD §9).
const english = { ...en, ...enEditor, ...enList, ...enDetail, ...enConnectors, ...enStarters, ...enModules }

export function registerMessages(): void {
  registerNamespace(APP_ID, async (locale) => (locale.split('-')[0] === 'en' ? english : {}))
}

registerMessages()
