import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import ProcessesTab from './ProcessesTab'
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
  processes,
  loading: false,
  error: null,
  setError: vi.fn(),
  successMessage: null,
  setSuccessMessage: vi.fn(),
  fetchProcessInstances: vi.fn(),
  fetchTasks: vi.fn()
})

const openStartForm = () => {
  fireEvent.click(screen.getByRole('button', { name: /Process: Hello World!/ }))
  fireEvent.click(screen.getByRole('button', { name: /Start Process Instance/ }))
}

describe('ProcessesTab start form', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('loads the start form from the process definition start-form endpoint and submits its variables', async () => {
    const StubStartForm = (props) => (
      <div>
        <span>Custom start form</span>
        <button type="button" onClick={() => props.onDataChange({ initiator: 'admin', message: 'hi' })}>fill</button>
      </div>
    )
    useDynamicComponent.mockReturnValue({ component: StubStartForm, loading: false, error: null })
    makeAuthenticatedRequest.mockResolvedValue({ ok: true, json: async () => ({ id: 'inst-1' }) })

    render(<ProcessesTab {...defaultProps()} />)
    openStartForm()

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
    expect(options.headers['Content-Type']).toBe('application/json')
    const body = JSON.parse(options.body)
    expect(body).not.toHaveProperty('businessKey')
    expect(body.processDefinitionKey).toBe('P001-helloWorld')
    expect(body.variables).toEqual([
      { name: 'initiator', type: 'string', value: 'admin' },
      { name: 'message', type: 'string', value: 'hi' }
    ])
  })

  it('renders no business key input when no start form component exists', async () => {
    useDynamicComponent.mockReturnValue({ component: null, loading: false, error: 'not found' })
    makeAuthenticatedRequest.mockResolvedValue({ ok: true, json: async () => ({ id: 'inst-2' }) })

    render(<ProcessesTab {...defaultProps()} />)
    openStartForm()

    expect(useDynamicComponent).toHaveBeenCalledWith(
      `${CONFIG.ENDPOINTS.PROCESS_DEFINITIONS}/pd-1/start-form`
    )
    expect(screen.queryByText('Custom start form')).not.toBeInTheDocument()
    expect(screen.queryByLabelText(/Business Key/i)).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /Start Process$/ }))

    await waitFor(() => expect(makeAuthenticatedRequest).toHaveBeenCalled())
    const body = JSON.parse(makeAuthenticatedRequest.mock.calls[0][1].body)
    expect(body).toEqual({ processDefinitionKey: 'P001-helloWorld' })
  })
})
