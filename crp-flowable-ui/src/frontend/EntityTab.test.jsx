import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import EntityTab from './EntityTab'
import { makeAuthenticatedRequest } from './utils/api'
import CONFIG from './config'

vi.mock('./utils/api', () => ({
  makeAuthenticatedRequest: vi.fn()
}))

const descriptor = {
  id: 'accounts',
  label: 'Accounts',
  entity: 'accounts',
  fields: [
    { name: 'id', type: 'integer' },
    { name: 'number', type: 'string' },
    { name: 'owner', type: 'string' }
  ]
}
const baseUrl = `${CONFIG.APP_API.ENTITIES}/accounts`

const accounts = [
  { id: 1, number: 'ACC-1', owner: 'Alice' },
  { id: 2, number: 'ACC-2', owner: 'Bob' }
]

const paged = (rows, total = rows.length, size = 20) => ({
  ok: true,
  json: async () => ({ data: rows, total, start: 0, size })
})

const isListCall = (url) => url.startsWith(`${baseUrl}?page=`)

describe('EntityTab', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('loads the first page with mandatory pagination params and renders the table', async () => {
    makeAuthenticatedRequest.mockResolvedValue(paged(accounts))

    render(<EntityTab descriptor={descriptor} setError={vi.fn()} setSuccessMessage={vi.fn()} />)

    expect(await screen.findByText('ACC-1')).toBeInTheDocument()
    expect(screen.getByText('ACC-2')).toBeInTheDocument()
    expect(makeAuthenticatedRequest).toHaveBeenCalledWith(`${baseUrl}?page=0&size=20`)
    expect(screen.getByText('Page 1 of 1 (2 items)')).toBeInTheDocument()
  })

  it('requests the next page when Next is clicked', async () => {
    const many = Array.from({ length: 20 }, (_, i) => ({ id: i + 1, number: `ACC-${i + 1}`, owner: `o${i}` }))
    makeAuthenticatedRequest.mockImplementation((url) => {
      if (url === `${baseUrl}?page=0&size=20`) {
        return Promise.resolve({ ok: true, json: async () => ({ data: many, total: 25, start: 0, size: 20 }) })
      }
      if (url === `${baseUrl}?page=1&size=20`) {
        return Promise.resolve({ ok: true, json: async () => ({ data: many.slice(0, 5), total: 25, start: 20, size: 20 }) })
      }
      return Promise.resolve(paged([]))
    })

    render(<EntityTab descriptor={descriptor} setError={vi.fn()} setSuccessMessage={vi.fn()} />)
    await screen.findByText('Page 1 of 2 (25 items)')

    fireEvent.click(screen.getByRole('button', { name: /Next/ }))

    await waitFor(() => expect(makeAuthenticatedRequest).toHaveBeenCalledWith(`${baseUrl}?page=1&size=20`))
    expect(await screen.findByText('Page 2 of 2 (25 items)')).toBeInTheDocument()
  })

  it('creates an entity via POST and reloads the list', async () => {
    makeAuthenticatedRequest
      .mockResolvedValueOnce(paged(accounts))
      .mockResolvedValueOnce({ ok: true, status: 201, json: async () => ({ id: 3, number: 'ACC-3', owner: 'Carol' }) })
      .mockResolvedValueOnce(paged([...accounts, { id: 3, number: 'ACC-3', owner: 'Carol' }]))

    render(<EntityTab descriptor={descriptor} setError={vi.fn()} setSuccessMessage={vi.fn()} />)
    await screen.findByText('ACC-1')

    fireEvent.click(screen.getByRole('button', { name: /Add/ }))
    fireEvent.change(screen.getByLabelText(/number:/i), { target: { value: 'ACC-3' } })
    fireEvent.change(screen.getByLabelText(/owner:/i), { target: { value: 'Carol' } })
    fireEvent.click(screen.getByRole('button', { name: /Save/ }))

    await waitFor(() => {
      const postCall = makeAuthenticatedRequest.mock.calls.find(
        ([url, options]) => url === baseUrl && options?.method === 'POST'
      )
      expect(postCall).toBeDefined()
      expect(JSON.parse(postCall[1].body)).toEqual({ number: 'ACC-3', owner: 'Carol' })
    })
    expect(await screen.findByText('ACC-3')).toBeInTheDocument()
  })

  it('renders all descriptor fields in the create form even when the table is empty', async () => {
    makeAuthenticatedRequest.mockResolvedValue(paged([]))

    render(<EntityTab descriptor={descriptor} setError={vi.fn()} setSuccessMessage={vi.fn()} />)
    await screen.findByText(/No accounts found/i)

    fireEvent.click(screen.getByRole('button', { name: /Add/ }))

    expect(screen.getByLabelText(/number:/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/owner:/i)).toBeInTheDocument()
    expect(screen.queryByLabelText(/^id:/i)).not.toBeInTheDocument()
  })

  it('renders numeric inputs for integer fields', async () => {
    const contractDescriptor = {
      id: 'contracts',
      label: 'Contracts',
      entity: 'contracts',
      fields: [
        { name: 'id', type: 'integer' },
        { name: 'contractId', type: 'string' },
        { name: 'accountId', type: 'reference', refEntity: 'accounts', refLabel: 'number' },
        { name: 'maxAmount', type: 'integer' }
      ]
    }
    makeAuthenticatedRequest.mockImplementation((url) => {
      if (url.includes('/acme-api/entities/accounts?')) return Promise.resolve(paged(accounts))
      return Promise.resolve(paged([]))
    })

    render(<EntityTab descriptor={contractDescriptor} setError={vi.fn()} setSuccessMessage={vi.fn()} />)
    await screen.findByText(/No contracts found/i)
    fireEvent.click(screen.getByRole('button', { name: /Add/ }))

    expect(screen.getByLabelText(/maxAmount:/i)).toHaveAttribute('type', 'number')
    expect(screen.getByLabelText(/contractId:/i)).toHaveAttribute('type', 'text')
  })

  it('marks required fields from the descriptor metadata', async () => {
    const contractDescriptor = {
      id: 'contracts',
      label: 'Contracts',
      entity: 'contracts',
      fields: [
        { name: 'id', type: 'integer' },
        { name: 'contractId', type: 'string' },
        { name: 'accountId', type: 'reference', refEntity: 'accounts', refLabel: 'number', required: true },
        { name: 'maxAmount', type: 'integer' }
      ]
    }
    makeAuthenticatedRequest.mockImplementation((url) => {
      if (url.includes('/acme-api/entities/accounts?')) return Promise.resolve(paged(accounts))
      return Promise.resolve(paged([]))
    })

    render(<EntityTab descriptor={contractDescriptor} setError={vi.fn()} setSuccessMessage={vi.fn()} />)
    await screen.findByText(/No contracts found/i)
    fireEvent.click(screen.getByRole('button', { name: /Add/ }))

    expect(screen.getByLabelText(/accountId:/i)).toBeRequired()
    expect(screen.getByLabelText(/contractId:/i)).not.toBeRequired()
  })

  it('renders reference fields as a dropdown of the referenced entity and submits the id as a number', async () => {
    const contractDescriptor = {
      id: 'contracts',
      label: 'Contracts',
      entity: 'contracts',
      fields: [
        { name: 'id', type: 'integer' },
        { name: 'contractId', type: 'string' },
        { name: 'accountId', type: 'reference', refEntity: 'accounts', refLabel: 'number', required: true },
        { name: 'maxAmount', type: 'integer' }
      ]
    }
    makeAuthenticatedRequest.mockImplementation((url, options) => {
      if (url.includes('/acme-api/entities/accounts?')) return Promise.resolve(paged(accounts))
      if (isListCall(url) && !options) return Promise.resolve(paged([]))
      if (url === `${CONFIG.APP_API.ENTITIES}/contracts` && options?.method === 'POST') {
        return Promise.resolve({ ok: true, status: 201, json: async () => ({ id: 5 }) })
      }
      return Promise.resolve(paged([]))
    })

    render(<EntityTab descriptor={contractDescriptor} setError={vi.fn()} setSuccessMessage={vi.fn()} />)
    await screen.findByText(/No contracts found/i)
    fireEvent.click(screen.getByRole('button', { name: /Add/ }))

    const accountSelect = await screen.findByLabelText(/accountId:/i)
    expect(accountSelect.tagName).toBe('SELECT')
    await waitFor(() => expect(screen.getByRole('option', { name: /ACC-1/ })).toBeInTheDocument())
    expect(screen.getByRole('option', { name: /ACC-2/ })).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText(/contractId:/i), { target: { value: 'C-9' } })
    fireEvent.change(accountSelect, { target: { value: '2' } })
    fireEvent.change(screen.getByLabelText(/maxAmount:/i), { target: { value: '500' } })
    fireEvent.click(screen.getByRole('button', { name: /Save/ }))

    await waitFor(() => {
      const postCall = makeAuthenticatedRequest.mock.calls.find(
        ([url, options]) => url === `${CONFIG.APP_API.ENTITIES}/contracts` && options?.method === 'POST'
      )
      expect(postCall).toBeDefined()
      expect(JSON.parse(postCall[1].body)).toEqual({ contractId: 'C-9', accountId: 2, maxAmount: 500 })
    })
  })

  it('deletes an entity via DELETE and reloads', async () => {
    makeAuthenticatedRequest
      .mockResolvedValueOnce(paged(accounts))
      .mockResolvedValueOnce({ ok: true, status: 204 })
      .mockResolvedValueOnce(paged([accounts[1]]))

    render(<EntityTab descriptor={descriptor} setError={vi.fn()} setSuccessMessage={vi.fn()} />)
    await screen.findByText('ACC-1')

    const deleteButtons = screen.getAllByRole('button', { name: /Delete/ })
    fireEvent.click(deleteButtons[0])

    await waitFor(() => {
      expect(makeAuthenticatedRequest).toHaveBeenCalledWith(`${baseUrl}/1`, { method: 'DELETE' })
    })
    await waitFor(() => {
      expect(screen.queryByText('ACC-1')).not.toBeInTheDocument()
    })
  })
})
