/* What shows when the page itself breaks, instead of nothing. */
import { Component, type ReactNode } from 'react';
import { storage } from '../lib/storage';

export class Trouble extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError() {
    return { broken: true };
  }
  render() {
    if (!this.state.broken) return this.props.children;
    const again = (clear: boolean) => () => {
      if (clear) storage.set('travel.copy', null);
      location.assign(location.pathname + location.search);
    };
    return (
      <main id="main">
        <div className="wide">
          <div className="narrow">
            <h1>Something broke</h1>
            <p className="lead" role="alert">
              Your saved trips are safe.
            </p>
            <div className="row left">
              <button type="button" className="btn" onClick={again(false)}>
                Reload the page
              </button>
              <button type="button" className="link" onClick={again(true)}>
                Reload and fetch everything again
              </button>
            </div>
          </div>
        </div>
      </main>
    );
  }
}
