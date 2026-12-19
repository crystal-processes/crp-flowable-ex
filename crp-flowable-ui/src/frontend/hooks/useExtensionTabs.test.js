import { describe, it, expect } from 'vitest'
import { loadExtensionTabs } from './useExtensionTabs'

describe('loadExtensionTabs', () => {
  it('loads a component per manifest entry with id, label and module', async () => {
    const manifest = [
      { id: 'accounts', label: 'Accounts', module: '/extensions/accounts.js' },
      { id: 'contracts', label: 'Contracts', module: '/extensions/contracts.js' }
    ]
    const fakeComponent = () => null
    const importModule = async (url) => {
      expect(url).toMatch(/^\/extensions\//)
      return { default: fakeComponent }
    }

    const tabs = await loadExtensionTabs(manifest, importModule)

    expect(tabs).toHaveLength(2)
    expect(tabs[0]).toMatchObject({ id: 'accounts', label: 'Accounts', component: fakeComponent })
    expect(tabs[1].id).toBe('contracts')
  })

  it('skips entries without id or module and modules without default export', async () => {
    const manifest = [
      { id: 'broken', module: '/extensions/broken.js' },
      { label: 'no-id', module: '/extensions/no-id.js' },
      { id: 'no-module' },
      { id: 'ok', label: 'OK', module: '/extensions/ok.js' }
    ]
    const importModule = async (url) =>
      url.endsWith('ok.js') ? { default: () => null } : {}

    const tabs = await loadExtensionTabs(manifest, importModule)

    expect(tabs.map((t) => t.id)).toEqual(['ok'])
  })

  it('returns an empty list for a non-array manifest', async () => {
    await expect(loadExtensionTabs(null, async () => ({}))).resolves.toEqual([])
    await expect(loadExtensionTabs({}, async () => ({}))).resolves.toEqual([])
  })
})
