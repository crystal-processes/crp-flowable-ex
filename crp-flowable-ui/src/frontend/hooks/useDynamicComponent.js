import { useState, useEffect } from 'react'
import React from 'react'
import { makeAuthenticatedRequest } from '../utils/api'

/**
 * Loads a JavaScript form component module from the given URL and returns it as a
 * React component. The code is imported as a blob module, so the component must have
 * a default export (same contract as the task form components loaded by FormEngine).
 *
 * Returns { component, loading, error }. When url is null, nothing is fetched and
 * component stays null. When the fetch fails or the code is empty, error is set and
 * component stays null, so callers can fall back to a default form.
 */
export function useDynamicComponent(url) {
  const [component, setComponent] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    if (!url) {
      setComponent(null)
      setError(null)
      setLoading(false)
      return
    }

    const loadComponent = async () => {
      setLoading(true)
      setError(null)
      try {
        const response = await makeAuthenticatedRequest(url)

        if (!response.ok) {
          throw new Error(`Failed to load form: ${response.statusText}`)
        }

        const componentCode = await response.text()

        if (!componentCode || componentCode.trim().length === 0) {
          throw new Error('Form component code is empty')
        }

        // Make React available globally for the dynamic component
        window.React = React

        const moduleBlob = new Blob([componentCode], { type: 'application/javascript' })
        const moduleUrl = URL.createObjectURL(moduleBlob)

        try {
          const module = await import(moduleUrl)
          const FormComponent = module.default

          if (!FormComponent) {
            throw new Error('Component does not have a default export')
          }

          setComponent(() => FormComponent)
        } finally {
          URL.revokeObjectURL(moduleUrl)
        }
      } catch (err) {
        console.error('Error loading form component:', err)
        setError(err.message)
        setComponent(null)
      } finally {
        setLoading(false)
      }
    }

    loadComponent()
  }, [url])

  return { component, loading, error }
}
