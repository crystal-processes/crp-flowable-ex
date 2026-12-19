import { useState, useEffect, useCallback } from 'react'
import { makeAuthenticatedRequest } from './utils/api'
import CONFIG from './config'

const DEFAULT_PAGE_SIZE = 20
const PAGE_SIZE_OPTIONS = [10, 20, 50]
const REF_PAGE_SIZE = 100 // server side cap for reference dropdowns

/**
 * Generic entity management page. The host application declares a tab descriptor
 * ({ id, label, entity, fields }) via GET /acme-api/ui-tabs; the page then performs
 * CRUD against /acme-api/entities/{entity}. List responses are always paged
 * ({ data, total, start, size }); the page never requests the full table.
 */
function EntityTab({ descriptor, setError, setSuccessMessage }) {
  const { entity, label } = descriptor
  const [items, setItems] = useState([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(0)
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState(null) // null | 'new' | item being edited
  const [formData, setFormData] = useState({})
  const [saving, setSaving] = useState(false)
  const [refOptions, setRefOptions] = useState({}) // reference field name -> referenced rows

  const baseUrl = `${CONFIG.APP_API.ENTITIES}/${entity}`

  // Load the rows of every referenced entity (foreign key dropdowns), following
  // the mandatory server side pagination until all rows are collected.
  useEffect(() => {
    const refFields = (Array.isArray(descriptor.fields) ? descriptor.fields : [])
      .filter((f) => f.type === 'reference')
    refFields.forEach((f) => {
      const fetchAllPages = async () => {
        try {
          const all = []
          let currentPage = 0
          let totalRows = Infinity
          while (all.length < totalRows && currentPage < 50) {
            const response = await makeAuthenticatedRequest(
              `${CONFIG.APP_API.ENTITIES}/${f.refEntity}?page=${currentPage}&size=${REF_PAGE_SIZE}`
            )
            if (!response.ok) break
            const json = await response.json()
            const rows = Array.isArray(json) ? json : (json.data || [])
            all.push(...rows)
            totalRows = Array.isArray(json) ? rows.length : (json.total ?? rows.length)
            currentPage += 1
          }
          setRefOptions((prev) => ({ ...prev, [f.name]: all }))
        } catch (err) {
          console.warn(`Failed to load ${f.refEntity} options:`, err.message)
        }
      }
      fetchAllPages()
    })
  }, [descriptor])

  const load = useCallback(async (pageToLoad, sizeToLoad) => {
    setLoading(true)
    try {
      const response = await makeAuthenticatedRequest(`${baseUrl}?page=${pageToLoad}&size=${sizeToLoad}`)
      if (response.ok) {
        const json = await response.json()
        if (Array.isArray(json)) {
          // legacy unpaged response fallback
          setItems(json)
          setTotal(json.length)
        } else {
          setItems(json.data || [])
          setTotal(json.total ?? (json.data || []).length)
        }
      } else {
        setError?.(`Failed to load ${label}: ${response.statusText}`)
        setItems([])
        setTotal(0)
      }
    } catch (err) {
      setError?.(`Connection error: ${err.message}`)
      setItems([])
      setTotal(0)
    } finally {
      setLoading(false)
    }
  }, [baseUrl, label, setError])

  // Reload from the first page whenever the entity or the page size changes
  useEffect(() => {
    setPage(0)
    load(0, pageSize)
  }, [load, pageSize]) // eslint-disable-line react-hooks/exhaustive-deps

  const descriptorFields = Array.isArray(descriptor.fields) ? descriptor.fields : []
  const columns = descriptorFields.length > 0
    ? descriptorFields.map((f) => f.name)
    : (items.length > 0 ? Object.keys(items[0]) : [])

  const fieldMeta = (name) => descriptorFields.find((f) => f.name === name)
  const isReferenceField = (name) => fieldMeta(name)?.type === 'reference'
  const isNumericField = (name) => {
    const meta = fieldMeta(name)
    if (meta) return meta.type === 'integer' || meta.type === 'number' || meta.type === 'reference'
    const reference = editing !== 'new' && editing != null ? editing : items[0]
    return reference ? typeof reference[name] === 'number' : false
  }

  const startCreate = () => {
    setEditing('new')
    setFormData({})
  }

  const startEdit = (item) => {
    setEditing(item)
    setFormData({ ...item })
  }

  const cancelEdit = () => {
    setEditing(null)
    setFormData({})
  }

  const handleChange = (e) => {
    const { name, value } = e.target
    setFormData((prev) => ({ ...prev, [name]: value }))
  }

  const save = async (e) => {
    if (e) e.preventDefault()
    setSaving(true)
    try {
      // restore numeric types based on the field metadata (or the edited row shape)
      const body = {}
      for (const [key, value] of Object.entries(formData)) {
        if (key === 'id') continue
        if (isNumericField(key) && value !== '' && value != null) {
          body[key] = Number(value)
        } else {
          body[key] = value === '' ? null : value
        }
      }

      const isUpdate = editing !== 'new' && editing != null
      const response = await makeAuthenticatedRequest(
        isUpdate ? `${baseUrl}/${editing.id}` : baseUrl,
        {
          method: isUpdate ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body)
        }
      )

      if (response.ok) {
        setSuccessMessage?.(`${label} ${isUpdate ? 'updated' : 'created'} successfully`)
        cancelEdit()
        await load(page, pageSize)
      } else {
        const errorData = await response.json().catch(() => ({}))
        setError?.(`Failed to save ${label}: ${errorData.message || response.statusText}`)
      }
    } catch (err) {
      setError?.(`Connection error: ${err.message}`)
    } finally {
      setSaving(false)
    }
  }

  const remove = async (id) => {
    try {
      const response = await makeAuthenticatedRequest(`${baseUrl}/${id}`, { method: 'DELETE' })
      if (response.ok || response.status === 204) {
        setSuccessMessage?.(`${label} deleted`)
        // stay on a valid page after deletion
        const lastPage = Math.max(0, Math.ceil((total - 1) / pageSize) - 1)
        const nextPage = Math.min(page, lastPage)
        setPage(nextPage)
        await load(nextPage, pageSize)
      } else {
        setError?.(`Failed to delete ${label}: ${response.statusText}`)
      }
    } catch (err) {
      setError?.(`Connection error: ${err.message}`)
    }
  }

  const formFields = descriptorFields.length > 0
    ? descriptorFields.map((f) => f.name).filter((c) => c !== 'id')
    : (editing === 'new'
        ? (columns.length > 0 ? columns.filter((c) => c !== 'id') : [])
        : Object.keys(formData).filter((c) => c !== 'id'))

  const totalPages = Math.max(1, Math.ceil(total / pageSize))

  return (
    <div className="tab-content entity-tab">
      <div className="entity-tab-header">
        <h3>{label}</h3>
        <button type="button" className="btn-primary" onClick={startCreate} disabled={editing !== null}>
          ➕ Add
        </button>
      </div>

      {loading ? (
        <p className="loading-message">⏳ Loading {label}...</p>
      ) : items.length > 0 ? (
        <table className="entity-table">
          <thead>
            <tr>
              {columns.map((col) => (
                <th key={col}>{col}</th>
              ))}
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id}>
                {columns.map((col) => (
                  <td key={col}>{item[col] == null ? '' : String(item[col])}</td>
                ))}
                <td className="entity-actions">
                  <button type="button" className="btn-secondary" onClick={() => startEdit(item)}>
                    ✏️ Edit
                  </button>
                  <button type="button" className="btn-secondary" onClick={() => remove(item.id)}>
                    🗑️ Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        !editing && <p className="empty-message">ℹ️ No {label.toLowerCase()} found</p>
      )}

      <div className="entity-pagination" role="navigation" aria-label={`${label} pagination`}>
        <button
          type="button"
          className="btn-secondary"
          disabled={page === 0 || loading}
          onClick={() => { setPage(page - 1); load(page - 1, pageSize) }}
        >
          ⬅️ Prev
        </button>
        <span role="status" aria-live="polite">
          Page {page + 1} of {totalPages} ({total} items)
        </span>
        <button
          type="button"
          className="btn-secondary"
          disabled={page >= totalPages - 1 || loading}
          onClick={() => { setPage(page + 1); load(page + 1, pageSize) }}
        >
          Next ➡️
        </button>
        <select
          aria-label="Items per page"
          className="form-input entity-page-size"
          value={pageSize}
          onChange={(e) => setPageSize(Number(e.target.value))}
        >
          {PAGE_SIZE_OPTIONS.map((option) => (
            <option key={option} value={option}>{option} / page</option>
          ))}
        </select>
      </div>

      {editing !== null && (
        <form onSubmit={save} className="start-process-form entity-form">
          {formFields.map((field) => {
            const meta = fieldMeta(field)
            const numeric = isNumericField(field)
            const required = meta?.required === true || meta?.required === 'true'
            const reference = isReferenceField(field)
            const options = refOptions[field] || []
            const refLabel = meta?.refLabel || 'id'
            return (
              <div className="form-group" key={field}>
                <label htmlFor={`entity-${field}`}>
                  <strong>{field}:{required ? ' *' : ''}</strong>
                </label>
                {reference ? (
                  <select
                    id={`entity-${field}`}
                    name={field}
                    value={formData[field] ?? ''}
                    onChange={handleChange}
                    className="form-input"
                    required={required}
                  >
                    {!required && <option value="">— select —</option>}
                    {options.map((option) => (
                      <option key={option.id} value={option.id}>
                        {option[refLabel] != null ? `${option[refLabel]} (#${option.id})` : `#${option.id}`}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type={numeric ? 'number' : 'text'}
                    id={`entity-${field}`}
                    name={field}
                    value={formData[field] ?? ''}
                    onChange={handleChange}
                    className="form-input"
                    required={required}
                  />
                )}
              </div>
            )
          })}
          <div className="form-actions">
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? '⏳ Saving...' : '✅ Save'}
            </button>
            <button type="button" onClick={cancelEdit} disabled={saving} className="btn-secondary">
              Cancel
            </button>
          </div>
        </form>
      )}
    </div>
  )
}

export default EntityTab
