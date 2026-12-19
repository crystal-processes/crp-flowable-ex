import { useEffect, useState } from 'react'
import React from 'react'

/**
 * Loads host application extension tabs from a manifest. Each manifest entry is
 * { id, label, module }; module is a JavaScript module served by the host
 * application whose default export is a React component rendered as the tab
 * content. The UI only reads id/label/module - the pages themselves are
 * host provided and are not interpreted by the UI.
 *
 * importModule is injectable for testing.
 */
export async function loadExtensionTabs(manifest, importModule) {
  const entries = Array.isArray(manifest) ? manifest : []
  const load = importModule || ((url) => import(url))

  // Make React available globally for the extension modules
  // (same contract as the dynamic form components).
  window.React = React

  const tabs = []
  for (const entry of entries) {
    if (!entry || !entry.id || !entry.module) {
      continue
    }
    try {
      const module = await load(entry.module)
      const component = module.default
      if (!component) {
        throw new Error('Extension module does not have a default export')
      }
      tabs.push({ id: entry.id, label: entry.label || entry.id, component })
    } catch (err) {
      console.warn(`Failed to load extension tab '${entry.id}':`, err.message)
    }
  }
  return tabs
}

/**
 * Fetches the extension manifest (CONFIG.EXTENSIONS.MANIFEST) and loads the
 * declared extension tab modules. Returns the list of loaded tabs
 * ([{ id, label, component }]); empty when the host app declares none.
 */
export function useExtensionTabs(manifestUrl) {
  const [tabs, setTabs] = useState([])

  useEffect(() => {
    let cancelled = false

    fetch(manifestUrl, { credentials: 'include' })
      .then((response) => (response.ok ? response.json() : []))
      .then((manifest) => loadExtensionTabs(manifest))
      .then((loaded) => {
        if (!cancelled) {
          setTabs(loaded)
        }
      })
      .catch((err) => {
        console.warn('No host application extensions available:', err.message)
        if (!cancelled) {
          setTabs([])
        }
      })

    return () => {
      cancelled = true
    }
  }, [manifestUrl])

  return tabs
}
