import { Component } from 'react';

/** Shows a message instead of a blank page if a component crashes while rendering. */
export default class ErrorBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <section className="card error crash" role="alert">
        <h2>Something went wrong on this page</h2>
        <p>{this.state.error.message}</p>
        <button type="button" className="secondary" onClick={() => window.location.reload()}>Reload</button>
      </section>
    );
  }
}
