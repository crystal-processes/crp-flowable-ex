import { useState, useEffect, useCallback, useMemo } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import './App.css'
import TasksTab from './TasksTab'
import ProcessesTab from './ProcessesTab'
import StatusTab from './StatusTab'
import ProcessInstancesTab from './ProcessInstancesTab'
import AppNavbar from './components/AppNavbar'
import AlertsSection from './components/AlertsSection'
import { useAuth } from './AuthContext'
import { useFilter } from './context/FilterContext'
import { useFetchFlowable } from './hooks/useFetchFlowable'
import { useAutoRefresh } from './hooks/useAutoRefresh'
import { useExtensionTabs } from './hooks/useExtensionTabs'
import { makeAuthenticatedRequest } from './utils/api'
import CONFIG from './config'

function App() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const {
    taskFilter,
    taskFilterType,
    showFinishedTasks,
    taskLimit
  } = useFilter()

  // Top level tabs: the built in "processes" tab plus the extension tabs declared by
  // the host application in the static extensions manifest. Legacy URLs
  // (?tab=tasks|instances|status) map onto the processes tab with the matching sub tab.
  const PROCESS_SUB_TABS = ['tasks', 'instances', 'status']
  const initialTabParam = searchParams.get('tab') || 'processes'
  const initialSubParam = searchParams.get('sub') || searchParams.get('status') || 'tasks'
  const initialTab = PROCESS_SUB_TABS.includes(initialTabParam) ? 'processes' : initialTabParam
  const initialProcessesSubTab = PROCESS_SUB_TABS.includes(initialTabParam)
    ? initialTabParam
    : (PROCESS_SUB_TABS.includes(initialSubParam) ? initialSubParam : 'tasks')

  // Separate loading states for different data sources
  const [tasksLoading, setTasksLoading] = useState(true)
  const [instancesLoading, setInstancesLoading] = useState(true)
  const [processesLoading, setProcessesLoading] = useState(false)

  // Data states
  const [tasks, setTasks] = useState([])
  const [processes, setProcesses] = useState([])
  const [processInstances, setProcessInstances] = useState([])

  // UI states
  const [selectedTask, setSelectedTask] = useState(null)
  const [autoRefresh, setAutoRefresh] = useState(CONFIG.REFRESH.AUTO_REFRESH_ENABLED)
  const [successMessage, setSuccessMessage] = useState(null)
  const [activeTab, setActiveTab] = useState(initialTab)
  const [processesSubTab, setProcessesSubTab] = useState(initialProcessesSubTab)
  const [statusSubTab, setStatusSubTab] = useState('processes')
  const [error, setError] = useState(null)

  // Load the host application extension tabs (static pages) once
  const extensionTabs = useExtensionTabs(CONFIG.EXTENSIONS.MANIFEST)

  // Sync active tab with URL
  const handleTabChange = useCallback((newTab) => {
    setActiveTab(newTab)
    setSearchParams({ tab: newTab, sub: processesSubTab })
  }, [setSearchParams, processesSubTab])

  // Sync processes sub-tab with URL
  const handleProcessesSubTabChange = useCallback((newSubTab) => {
    setProcessesSubTab(newSubTab)
    setSearchParams({ tab: 'processes', sub: newSubTab })
  }, [setSearchParams])

  // Sync status sub-tab with URL
  const handleStatusSubTabChange = useCallback((newSubTab) => {
    setStatusSubTab(newSubTab)
  }, [])

  // Fetch tasks from Flowable REST API
  const fetchTasks = useCallback(async (finished = showFinishedTasks, filter = taskFilter, filterType = taskFilterType) => {
    setTasksLoading(true)
    setError(null)
    try {
      const requestBody = {
        start: 0,
        size: taskLimit,
        sort: 'startTime',
        order: 'desc',
        finished: finished
      }

      // Add filter parameter based on selected filter type
      if (filter && filter.trim()) {
        switch (filterType) {
          case 'name':
            requestBody.nameLikeIgnoreCase = '%' + filter.trim() + '%'
            break
          case 'businessKey':
            requestBody.processInstanceBusinessKeyLike = '%' + filter.trim() + '%'
            break
          case 'processName':
            requestBody.processDefinitionNameLike = '%' + filter.trim() + '%'
            break
          case 'taskKey':
            requestBody.taskDefinitionKeyLike = '%' + filter.trim() + '%'
            break
          default:
            requestBody.nameLikeIgnoreCase = '%' + filter.trim() + '%'
        }
      }

      const response = await makeAuthenticatedRequest(CONFIG.ENDPOINTS.HISTORIC_TASK_INSTANCES, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(requestBody)
      })

      if (response.ok) {
        const json = await response.json()
        const tasksData = json.data || []
        setTasks(Array.isArray(tasksData) ? tasksData : [])
        console.log('Tasks loaded from Flowable API:', json)
      } else {
        const errorMsg = 'Failed to fetch tasks from Flowable'
        setError(errorMsg)
        setTasks([])
      }
    } catch (error) {
      console.error('Error fetching tasks:', error)
      const errorMsg = `Connection error: ${error.message}`
      setError(errorMsg)
      setTasks([])
    } finally {
      setTasksLoading(false)
    }
  }, [taskFilter, taskFilterType, showFinishedTasks, taskLimit])

  // Fetch process definitions from Flowable REST API
  const fetchProcesses = useCallback(async () => {
    setProcessesLoading(true)
    setError(null)
    try {
      const response = await makeAuthenticatedRequest(
        CONFIG.ENDPOINTS.PROCESS_DEFINITIONS + '?latest=true&sort=name&order=asc&start=0&size=50'
      )
      if (response.ok) {
        const json = await response.json()
        const processesData = json.data || []
        setProcesses(Array.isArray(processesData) ? processesData : [])
        console.log('Processes loaded from Flowable API:', json)
      } else {
        setError('Failed to fetch processes from Flowable')
        setProcesses([])
      }
    } catch (error) {
      console.error('Error fetching processes:', error)
      setError(`Connection error: ${error.message}`)
      setProcesses([])
    } finally {
      setProcessesLoading(false)
    }
  }, [])

  // Fetch process instances from Flowable REST API
  const fetchProcessInstances = useCallback(async () => {
    setInstancesLoading(true)
    setError(null)
    try {
      const response = await makeAuthenticatedRequest(
        CONFIG.ENDPOINTS.PROCESS_INSTANCES + '?sort=startTime&order=desc&start=0&size=50'
      )
      if (response.ok) {
        const json = await response.json()
        const instancesData = json.data || []
        setProcessInstances(Array.isArray(instancesData) ? instancesData : [])
        console.log('Process instances loaded from Flowable API:', json)
      } else {
        setError('Failed to fetch process instances')
        setProcessInstances([])
      }
    } catch (error) {
      console.error('Error fetching process instances:', error)
      setError(`Connection error: ${error.message}`)
      setProcessInstances([])
    } finally {
      setInstancesLoading(false)
    }
  }, [])

  // Auto-load tasks, process instances and process definitions on component mount,
  // so the process start dialog and the process definitions page have data immediately
  useEffect(() => {
    fetchTasks(showFinishedTasks, taskFilter, taskFilterType)
    fetchProcessInstances()
    fetchProcesses()
  }, [])

  // Auto-refresh based on active processes sub-tab and settings
  const onProcessesTab = activeTab === 'processes'
  useAutoRefresh(
    autoRefresh && onProcessesTab && processesSubTab === 'tasks',
    () => fetchTasks(showFinishedTasks, taskFilter, taskFilterType),
    CONFIG.REFRESH.INTERVAL
  )

  useAutoRefresh(
    autoRefresh && onProcessesTab && processesSubTab === 'instances',
    fetchProcessInstances,
    CONFIG.REFRESH.INTERVAL
  )

  useAutoRefresh(
    autoRefresh && onProcessesTab && processesSubTab === 'status',
    () => {
      fetchTasks(showFinishedTasks, taskFilter, taskFilterType)
      fetchProcesses()
    },
    CONFIG.REFRESH.INTERVAL
  )

  // Navigate to the process instances sub-tab of the processes tab
  const navigateToProcessInstance = useCallback((instanceId) => {
    setActiveTab('processes')
    setProcessesSubTab('instances')
  }, [])

  // Overall loading state for backward compatibility
  const loading = useMemo(() => tasksLoading || instancesLoading, [tasksLoading, instancesLoading])

  // The host application extension tab matching the active top level tab (if any)
  const activeExtensionTab = extensionTabs.find((t) => t.id === activeTab)

  const processesSubTabs = [
    { id: 'tasks', label: `📋 Active Tasks (${tasks.length})`, onClick: () => fetchTasks(showFinishedTasks, taskFilter, taskFilterType) },
    { id: 'instances', label: `🔄 Process Instances (${processInstances.length})`, onClick: fetchProcessInstances },
    { id: 'status', label: '📊 Status', onClick: fetchProcesses }
  ]

  return (
    <div className="app-layout">
      <main className="main-content">
        <AppNavbar
          user={user}
          activeTab={activeTab}
          setActiveTab={handleTabChange}
          extraTabs={extensionTabs}
          onLogout={() => {
            logout()
            navigate('/login')
          }}
        />

        <AlertsSection
          error={error}
          successMessage={successMessage}
          onRetry={() => fetchTasks(showFinishedTasks, taskFilter, taskFilterType)}
          onCloseSuccess={() => setSuccessMessage(null)}
        />

        <div className="tabs-content">
          {activeTab === 'processes' && (
            <div className="tab-content processes-panel">
              <div className="subtabs-bar" role="tablist" aria-label="Processes">
                {processesSubTabs.map((subTab) => (
                  <button
                    key={subTab.id}
                    role="tab"
                    aria-selected={processesSubTab === subTab.id}
                    className={`subtab-button ${processesSubTab === subTab.id ? 'active' : ''}`}
                    onClick={() => {
                      handleProcessesSubTabChange(subTab.id)
                      subTab.onClick()
                    }}
                  >
                    {subTab.label}
                  </button>
                ))}
              </div>

              {processesSubTab === 'tasks' && (
                <TasksTab
                  tasks={tasks}
                  selectedTask={selectedTask}
                  setSelectedTask={setSelectedTask}
                  loading={tasksLoading}
                  fetchTasks={fetchTasks}
                  fetchProcessInstances={fetchProcessInstances}
                  onNavigateToInstance={navigateToProcessInstance}
                />
              )}

              {processesSubTab === 'instances' && (
                <ProcessInstancesTab
                  loading={instancesLoading}
                  error={error}
                  setError={setError}
                  processInstances={processInstances}
                  fetchProcessInstances={fetchProcessInstances}
                  processes={processes}
                  setSuccessMessage={setSuccessMessage}
                  fetchTasks={fetchTasks}
                />
              )}

              {processesSubTab === 'status' && (
                <StatusTab
                  tasks={tasks}
                  processes={processes}
                  tasksLoading={tasksLoading}
                  processesLoading={processesLoading}
                  autoRefresh={autoRefresh}
                  setAutoRefresh={setAutoRefresh}
                  fetchTasks={fetchTasks}
                  fetchProcessInstances={fetchProcessInstances}
                  fetchProcesses={fetchProcesses}
                  error={error}
                  setError={setError}
                  successMessage={successMessage}
                  setSuccessMessage={setSuccessMessage}
                  statusSubTab={statusSubTab}
                  setStatusSubTab={handleStatusSubTabChange}
                />
              )}
            </div>
          )}

          {activeTab !== 'processes' && activeExtensionTab && (
            <activeExtensionTab.component />
          )}
        </div>
      </main>
    </div>
  )
}

export default App
