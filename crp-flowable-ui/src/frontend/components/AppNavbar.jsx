import React, { useMemo } from 'react'

function AppNavbar({
  user,
  activeTab,
  setActiveTab,
  extraTabs = [],
  onLogout
}) {
  // Top level tabs: the built in "Processes" tab plus the extension tabs declared by
  // the host application in its static extensions manifest.
  const tabButtons = useMemo(() => [
    {
      id: 'processes',
      label: '⚙️ Processes',
      count: null,
      onClick: () => {}
    },
    ...extraTabs.map((tab) => ({
      id: tab.id,
      label: tab.label,
      count: null,
      onClick: () => {}
    }))
  ], [extraTabs])

  return (
    <nav className="navbar" role="navigation" aria-label="Main navigation">
      <div className="navbar-content">
        <div className="navbar-title">
          <h2>
            <img src="/favicon.svg" alt="CRP Flowable Logo" width="64" height="64" />
          </h2>
        </div>

        <div className="navbar-tabs" role="tablist">
          {tabButtons.map((tab) => (
            <button
              key={tab.id}
              role="tab"
              aria-selected={activeTab === tab.id}
              aria-controls={`panel-${tab.id}`}
              className={`navbar-tab ${activeTab === tab.id ? 'active' : ''}`}
              onClick={() => {
                setActiveTab(tab.id)
                tab.onClick()
              }}
            >
              {tab.label}
              {tab.count !== null && ` (${tab.count})`}
            </button>
          ))}
        </div>

        <div className="navbar-status">
          <div className="user-info">
            <span className="user-name" aria-label="Current user">
              👤 {user?.username || 'User'}
            </span>
            <button
              onClick={onLogout}
              className="btn-logout"
              title="Logout from application"
              aria-label="Logout"
            >
              🚪 Logout
            </button>
          </div>
        </div>
      </div>
    </nav>
  )
}

export default AppNavbar
