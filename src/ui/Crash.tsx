import { Component, type ReactNode } from 'react';
import { track } from '../config/analytics';
import { freshProject } from '../data/guide';
import { dropResult, KEPT, useStore } from '../state/store';
import { useFeedback } from '../state/feedback';
import { saveProject } from './App';
import { Feedback } from './Feedback';

/** The last resort: a drawing error does not leave a white page, and the project can be downloaded. */
export default class Crash extends Component<{ children: ReactNode }, { bad: boolean }> {
  state = { bad: false };
  static getDerivedStateFromError = () => ({ bad: true });
  componentDidCatch(e: Error) { track('app_crash', { message: e.name }); void dropResult(); }
  private over = () => { const s = useStore.getState(); const kept = s.load(freshProject()); s.set({ step: 'devices', view: 'top', tool: 'select', mesh: false, msg: kept ? KEPT : null }); this.setState({ bad: false }); };
  render() {
    if (!this.state.bad) return this.props.children;
    return <main className="crash"><h1>Something went wrong</h1><p>This desk could not be shown. Reload the page to try again. If that does not help, download the project to keep a copy, then start over with a new desk.</p>
      <div><button className="primary" onClick={() => saveProject(useStore.getState().project)}>Download project</button><button className="second" onClick={this.over}>Start over</button><button className="second" onClick={() => useFeedback.getState().open('problem')}>Report this problem</button></div><Feedback /></main>;
  }
}
