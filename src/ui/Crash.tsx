import { Component, type ReactNode } from 'react';
import { freshProject } from '../data/guide';
import { KEPT, useStore } from '../state/store';
import { saveProject } from './App';

/** Ostatnia deska ratunku: błąd rysowania nie zostawia białej strony, a projekt da się pobrać. */
export default class Crash extends Component<{ children: ReactNode }, { bad: boolean }> {
  state = { bad: false };
  static getDerivedStateFromError = () => ({ bad: true });
  private over = () => { const s = useStore.getState(); const kept = s.load(freshProject()); s.set({ step: 'devices', view: 'top', tool: 'select', mesh: false, msg: kept ? KEPT : null }); this.setState({ bad: false }); };
  render() {
    if (!this.state.bad) return this.props.children;
    return <main className="crash"><h1>Something went wrong</h1><p>This desk could not be shown. Download the project to keep a copy, then start over with a new desk.</p>
      <div><button className="primary" onClick={() => saveProject(useStore.getState().project)}>Download project</button><button className="second" onClick={this.over}>Start over</button></div></main>;
  }
}
