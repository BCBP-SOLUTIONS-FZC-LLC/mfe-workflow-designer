// The English catalogue against the source (LLD §9): every key the UI asks for exists, every key is used,
// every message formats through the SDK, per-screen files keep their prefix, and no JSX carries literal text.
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { t } from '@bcbp-solutions-fzc-llc/frontend-sdk/i18n'
import { describe, expect, it } from '@rstest/core'
import { APP_ID } from '../../../src/shared/constants/app'

const SRC = resolve(__dirname, '../../../src')
const LOCALES = join(SRC, 'app/configuration/locales')

/** The chrome's en.json and each screen's en/<screen>.json (keys prefixed by the screen). */
function catalogueFiles(): { file: string; keys: Record<string, string> }[] {
  const screens = existsSync(join(LOCALES, 'en')) ? readdirSync(join(LOCALES, 'en')).filter((f) => f.endsWith('.json')).map((f) => join('en', f)) : []
  return ['en.json', ...screens].map((file) => ({ file, keys: JSON.parse(readFileSync(join(LOCALES, file), 'utf8')) as Record<string, string> }))
}
const files = catalogueFiles()
const catalogue: Record<string, string> = Object.assign({}, ...files.map((f) => f.keys))

function sourceFiles(dir: string): { file: string; text: string }[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
    d.isDirectory() ? sourceFiles(join(dir, d.name)) : /\.tsx?$/.test(d.name) ? [{ file: join(dir, d.name), text: readFileSync(join(dir, d.name), 'utf8') }] : [],
  )
}
const sources = sourceFiles(SRC)
const code = sources.map((s) => s.text).join('\n')

/** Keys passed to t() or msg() as string literals. */
const literalKeys = new Set([...code.matchAll(/\b(?:t|msg)\(\s*'([^']+)'/g)].map((m) => m[1]!))

describe('English catalogue', () => {
  it('has every key the UI asks for', () => {
    expect([...literalKeys].filter((key) => !(key in catalogue))).toEqual([])
  })

  it('has no key the source never names (as a literal, including keys held in lists)', () => {
    expect(Object.keys(catalogue).filter((key) => !code.includes(`'${key}'`) && !code.includes(`"${key}"`))).toEqual([])
  })

  it('formats every message through the SDK', () => {
    for (const key of Object.keys(catalogue)) {
      const text = t(APP_ID, key, { count: 1, name: 'n', date: 'd', limit: 1, current: 1, version: 1, key: 'k', page: 1, pages: 1, code: 'c', trace: 't' })
      expect(text, key).not.toBe(key)
      expect(text.trim(), key).not.toBe('')
    }
  })

  it('keeps each screen file\'s keys under its own prefix, with no key in two files', () => {
    const seen = new Map<string, string>()
    for (const { file, keys } of files.filter((f) => f.file !== 'en.json')) {
      const prefix = file.replace(/^en[\\/]/, '').replace('.json', '')
      for (const key of Object.keys(keys)) {
        // The viewer is part of D2's chunk and its two strings live with D2's.
        const extra: Record<string, string[]> = { detail: ['viewer.'] }
        expect(key.startsWith(`${prefix}.`) || (extra[prefix] ?? []).some((p) => key.startsWith(p)), `${file}: ${key}`).toBe(true)
        expect(seen.has(key) || key in files[0]!.keys, `${key} is in two files`).toBe(false)
        seen.set(key, file)
      }
    }
  })
})

describe('hard-coded text', () => {
  it('has no literal sentence between JSX tags: UI text comes from the catalogue', () => {
    // Two or more words of letters between > and <, on one line. Expressions ({t('…')}) and symbols are not text.
    const offenders = sources
      .filter(({ file }) => file.endsWith('.tsx'))
      .filter(({ text }) => />\s*[A-Za-z][A-Za-z']*(?: [A-Za-z][A-Za-z']*)+\s*</.test(text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')))
      .map(({ file }) => file.replace(`${SRC}/`, 'src/'))
    expect(offenders).toEqual([])
  })
})
