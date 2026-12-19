import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import Modal from './Modal'

describe('Modal', () => {
  it('renders title and children inside a dialog', () => {
    render(<Modal title="Start process" onClose={vi.fn()}><p>content</p></Modal>)
    expect(screen.getByRole('dialog', { name: 'Start process' })).toBeInTheDocument()
    expect(screen.getByText('content')).toBeInTheDocument()
  })

  it('closes on close button, backdrop click and ESC', () => {
    const onClose = vi.fn()
    const { rerender } = render(<Modal title="t" onClose={onClose}><p>x</p></Modal>)
    fireEvent.click(screen.getByRole('button', { name: 'Close dialog' }))
    expect(onClose).toHaveBeenCalledTimes(1)

    rerender(<Modal title="t" onClose={onClose}><p>x</p></Modal>)
    fireEvent.click(screen.getByRole('presentation'))
    expect(onClose).toHaveBeenCalledTimes(2)

    rerender(<Modal title="t" onClose={onClose}><p>x</p></Modal>)
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(3)
  })

  it('does not close when clicking inside the dialog', () => {
    const onClose = vi.fn()
    render(<Modal title="t" onClose={onClose}><p>inner</p></Modal>)
    fireEvent.click(screen.getByText('inner'))
    expect(onClose).not.toHaveBeenCalled()
  })
})
