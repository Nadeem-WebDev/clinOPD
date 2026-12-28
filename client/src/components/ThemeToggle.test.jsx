import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { ThemeProvider } from '../context/ThemeContext.jsx'
import ThemeToggle from './ThemeToggle.jsx'

function createMemoryStorage() {
  const store = new Map()
  return {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  }
}

function renderToggle() {
  return render(
    <ThemeProvider>
      <ThemeToggle />
    </ThemeProvider>,
  )
}

describe('ThemeToggle', () => {
  let storage

  beforeEach(() => {
    storage = createMemoryStorage()
    vi.stubGlobal('localStorage', storage)
    document.documentElement.classList.remove('dark')
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    document.documentElement.classList.remove('dark')
  })

  it('follows the device theme by default and toggles between light and dark', () => {
    renderToggle()

    const toDark = screen.getByRole('button', { name: 'Switch to dark mode' })
    expect(document.documentElement).not.toHaveClass('dark')

    fireEvent.click(toDark)
    expect(document.documentElement).toHaveClass('dark')
    expect(storage.getItem('clinic-crm-theme')).toBe('dark')

    const toLight = screen.getByRole('button', { name: 'Switch to light mode' })
    fireEvent.click(toLight)
    expect(document.documentElement).not.toHaveClass('dark')
    expect(storage.getItem('clinic-crm-theme')).toBe('light')
  })

  it('honours a saved dark theme preference on load', () => {
    storage.setItem('clinic-crm-theme', 'dark')
    renderToggle()

    expect(document.documentElement).toHaveClass('dark')
    expect(screen.getByRole('button', { name: 'Switch to light mode' })).toBeInTheDocument()
  })
})
