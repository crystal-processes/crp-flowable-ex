import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import AppNavbar from './AppNavbar'

describe('AppNavbar', () => {
  const defaultProps = {
    user: { username: 'admin' },
    activeTab: 'processes',
    setActiveTab: vi.fn(),
    onLogout: vi.fn()
  }

  it('renders navigation bar with user info', () => {
    render(<AppNavbar {...defaultProps} />)

    expect(screen.getByLabelText('Logout')).toBeInTheDocument()
  })

  it('displays the built in Processes tab and host declared tabs', () => {
    render(
      <AppNavbar
        {...defaultProps}
        extraTabs={[
          { id: 'accounts', label: 'Accounts', entity: 'accounts' },
          { id: 'contracts', label: 'Contracts', entity: 'contracts' }
        ]}
      />
    )

    expect(screen.getByText(/Processes/)).toBeInTheDocument()
    expect(screen.getByText('Accounts')).toBeInTheDocument()
    expect(screen.getByText('Contracts')).toBeInTheDocument()
  })

  it('highlights active tab', () => {
    render(<AppNavbar {...defaultProps} activeTab="processes" />)

    const processesButton = screen.getByText(/Processes/).closest('button')
    expect(processesButton).toHaveClass('active')
  })

  it('calls setActiveTab on tab click', () => {
    const setActiveTab = vi.fn()
    render(
      <AppNavbar
        {...defaultProps}
        setActiveTab={setActiveTab}
        extraTabs={[{ id: 'accounts', label: 'Accounts', entity: 'accounts' }]}
      />
    )

    fireEvent.click(screen.getByText('Accounts'))

    expect(setActiveTab).toHaveBeenCalledWith('accounts')
  })

  it('calls onLogout when logout button is clicked', () => {
    const onLogout = vi.fn()
    render(<AppNavbar {...defaultProps} onLogout={onLogout} />)

    const logoutButton = screen.getByText('🚪 Logout')
    fireEvent.click(logoutButton)

    expect(onLogout).toHaveBeenCalled()
  })

  it('renders with alt text for logo', () => {
    render(<AppNavbar {...defaultProps} />)

    const logo = screen.getByAltText('CRP Flowable Logo')
    expect(logo).toBeInTheDocument()
  })
})
