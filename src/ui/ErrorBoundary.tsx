import { Component } from 'react'
import type { ReactNode } from 'react'
import { APP } from '../constants/copy'

/** Last resort: offer a clean start instead of a blank page if rendering throws. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error: unknown) {
    console.error(error)
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className="splash">
        <p>{APP.crashed}</p>
        <button type="button" className="primary" onClick={() => {
          window.location.hash = ''
          window.location.reload()
        }}>{APP.startOver}</button>
      </div>
    )
  }
}
