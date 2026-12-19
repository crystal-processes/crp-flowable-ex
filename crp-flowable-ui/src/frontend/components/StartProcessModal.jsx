import { useState, useCallback } from 'react'
import { makeAuthenticatedRequest } from '../utils/api'
import { useDynamicComponent } from '../hooks'
import Modal from './Modal'
import CONFIG from '../config'

/**
 * "Start process instance" flow: a header button (styled like the entity pages'
 * "Add new" button) opens a modal listing the deployed process definitions; picking
 * one shows its start form (dynamically loaded when the definition declares
 * flowable:formKey) inside the same modal.
 */
function StartProcessModal({ open, processes, onClose, setError, setSuccessMessage, fetchProcessInstances, fetchTasks }) {
  const [selectedProcess, setSelectedProcess] = useState(null)
  const [startingProcess, setStartingProcess] = useState(false)
  const [startFormData, setStartFormData] = useState({})

  // When the process definition declares a start form (flowable:formKey on the start
  // event), the backend serves the form component at the start-form endpoint. The
  // component is loaded dynamically, same as task forms. When there is no start form,
  // component stays null and the start form is empty.
  const startFormUrl = open && selectedProcess
    ? `${CONFIG.ENDPOINTS.PROCESS_DEFINITIONS}/${selectedProcess.id}/start-form`
    : null
  const { component: StartFormComponent, loading: startFormLoading } = useDynamicComponent(startFormUrl)

  const close = useCallback(() => {
    setSelectedProcess(null)
    setStartFormData({})
    onClose()
  }, [onClose])

  const selectProcess = useCallback((process) => {
    setSelectedProcess(process)
    setStartFormData({})
  }, [])

  const backToList = useCallback(() => {
    setSelectedProcess(null)
    setStartFormData({})
  }, [])

  const startProcessInstance = useCallback(async (e) => {
    e.preventDefault()

    if (!selectedProcess) {
      setError('Please select a process')
      return
    }

    setStartingProcess(true)
    setError(null)
    setSuccessMessage(null)

    try {
      const variables = Object.entries(startFormData).map(([name, value]) => ({
        name: name,
        type: typeof value,
        value: value
      }))

      const requestBody = {
        processDefinitionKey: selectedProcess.key,
        ...(variables.length > 0 ? { variables: variables } : {})
      }

      const response = await makeAuthenticatedRequest(CONFIG.ENDPOINTS.PROCESS_INSTANCES, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(requestBody)
      })

      if (response.ok) {
        const result = await response.json()
        console.log('Process instance started:', result)
        setSuccessMessage(`✅ Process "${selectedProcess.name}" started successfully! Instance ID: ${result.id}`)

        close()

        if (fetchProcessInstances) {
          fetchProcessInstances()
        }
        if (fetchTasks) {
          fetchTasks()
        }
      } else {
        const errorData = await response.json()
        setError(`Failed to start process: ${errorData.message || 'Unknown error'}`)
      }
    } catch (error) {
      console.error('Error starting process:', error)
      setError(`Connection error: ${error.message}`)
    } finally {
      setStartingProcess(false)
    }
  }, [selectedProcess, startFormData, setError, setSuccessMessage, fetchProcessInstances, fetchTasks, close])

  if (!open) {
    return null
  }

  return (
    <Modal
      title={selectedProcess ? `Start: ${selectedProcess.name}` : 'Start process instance'}
      onClose={close}
    >
      {!selectedProcess ? (
        processes.length > 0 ? (
          <div className="processes-list" role="listbox" aria-label="Deployed process definitions">
            {processes.map((process) => (
              <div
                key={process.id}
                className="process-item"
                onClick={() => selectProcess(process)}
                role="option"
                aria-selected={false}
                tabIndex={0}
                onKeyDown={(e) => { if (e.key === 'Enter') selectProcess(process) }}
                aria-label={`Process: ${process.name}`}
              >
                <h4>{process.name}</h4>
                <p className="process-id">Key: {process.key}</p>
                <p className="process-version">Version: {process.version}</p>
              </div>
            ))}
          </div>
        ) : (
          <p className="empty-message">ℹ️ No processes available</p>
        )
      ) : (
        <form onSubmit={startProcessInstance} className="start-process-form">
          <div className="form-group">
            <label htmlFor="processName"><strong>Selected Process:</strong></label>
            <p className="selected-value">{selectedProcess.name} ({selectedProcess.key})</p>
          </div>

          {startFormLoading && (
            <p className="loading-message">⏳ Loading start form...</p>
          )}

          {StartFormComponent && (
            <div className="form-group start-form-component">
              <StartFormComponent
                onDataChange={setStartFormData}
                formData={startFormData}
                processDefinitionId={selectedProcess.id}
              />
            </div>
          )}

          <div className="form-actions">
            <button
              type="submit"
              disabled={startingProcess}
              className="btn-primary"
            >
              {startingProcess ? '⏳ Starting...' : '✅ Start Process'}
            </button>
            <button
              type="button"
              onClick={backToList}
              className="btn-secondary"
              aria-label="Back to process list"
            >
              Cancel
            </button>
          </div>
        </form>
      )}
    </Modal>
  )
}

export default StartProcessModal
