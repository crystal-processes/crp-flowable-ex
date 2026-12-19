import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import ProcessInstancesTab from './ProcessInstancesTab'
import { makeAuthenticatedRequest } from './utils/api'
import { useDynamicComponent } from './hooks'
import CONFIG from './config'

vi.mock('./utils/api', () => ({
  makeAuthenticatedRequest: vi.fn()
}))

vi.mock('./hooks', () => ({
  useDynamicComponent: vi.fn()
}))

const processes = [
  { id: 'pd-1', key: 'P001-helloWorld', name: 'Hello World!', version: 1 }
]

const defaultProps = () => ({
  loading: false,
  error: null,
  setError: vi.fn(),
  processInstances: [],
  fetchProcessInstances: vi.fn(),
  processes,
  setSuccessMessage: vi.fn(),
  fetchTasks: vi.fn()
})

describe('ProcessInstancesTab start process instance', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('opens a modal with the deployed process definitions from the header button and starts the selected one', async () => {
    const StubStartForm = (props) => (
      <div>
        <span>Custom start form</span>
        <button type="button" onClick={() => props.onDataChange({ initiator: 'admin' })}>fill</button>
      </div>
    )
    useDynamicComponent.mockReturnValue({ component: StubStartForm, loading: false, error: null })
    makeAuthenticatedRequest.mockResolvedValue({ ok: true, json: async () => ({ id: 'inst-9' }) })

    render(<ProcessInstancesTab {...defaultProps()} />)

    fireEvent.click(screen.getByRole('button', { name: /➕ Start process instance/ }))
    expect(screen.getByRole('dialog', { name: 'Start process instance' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('option', { name: /Process: Hello World!/ }))

    expect(useDynamicComponent).toHaveBeenCalledWith(
      `${CONFIG.ENDPOINTS.PROCESS_DEFINITIONS}/pd-1/start-form`
    )
    expect(await screen.findByText('Custom start form')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'fill' }))
    fireEvent.click(screen.getByRole('button', { name: /Start Process$/ }))

    await waitFor(() => expect(makeAuthenticatedRequest).toHaveBeenCalled())
    const [url, options] = makeAuthenticatedRequest.mock.calls[0]
    expect(url).toBe(CONFIG.ENDPOINTS.PROCESS_INSTANCES)
    expect(options.method).toBe('POST')
    const body = JSON.parse(options.body)
    expect(body.processDefinitionKey).toBe('P001-helloWorld')
    expect(body.variables).toEqual([{ name: 'initiator', type: 'string', value: 'admin' }])
  })

  it('closes the modal via the close button without starting anything', () => {
    useDynamicComponent.mockReturnValue({ component: null, loading: false, error: null })
    render(<ProcessInstancesTab {...defaultProps()} />)

    fireEvent.click(screen.getByRole('button', { name: /➕ Start process instance/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Close dialog' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(makeAuthenticatedRequest).not.toHaveBeenCalled()
  })
})
