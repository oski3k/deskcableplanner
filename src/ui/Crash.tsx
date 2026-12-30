import { Component, type ReactNode } from 'react';
import { track } from '../config/analytics';
import { freshProject } from '../data/guide';
import { dropResult, KEPT, useStore } from '../state/store';
import { useFeedback } from '../state/feedback';
import { saveProject } from './App';
import { tr } from '../i18n/lang';
import { Feedback } from './Feedback';

/** The last resort: a drawing error does not leave a white page, and the project can be downloaded. */
export default class Crash extends Component<{ children: ReactNode }, { bad: boolean }> {
  state = { bad: false };
  static getDerivedStateFromError = () => ({ bad: true });
  componentDidCatch(e: Error) { track('app_crash', { message: e.name }); void dropResult(); }
  private over = () => { const s = useStore.getState(); const kept = s.load(freshProject()); s.set({ step: 'devices', view: 'top', tool: 'select', mesh: false, msg: kept ? KEPT : null }); this.setState({ bad: false }); };
  render() {
    if (!this.state.bad) return this.props.children;
    return <main className="crash"><h1>{tr('Something went wrong', 'Coś poszło nie tak')}</h1><p>{tr('This desk could not be shown. Reload the page to try again. If that does not help, download the project to keep a copy, then start over with a new desk.', 'Nie udało się pokazać tego biurka. Odśwież stronę i spróbuj ponownie. Jeśli to nie pomoże, pobierz projekt, żeby zachować kopię, i zacznij od nowego biurka.')}</p>
      <div><button className="primary" onClick={() => saveProject(useStore.getState().project)}>{tr('Download project', 'Pobierz projekt')}</button><button className="second" onClick={this.over}>{tr('Start over', 'Zacznij od nowa')}</button><button className="second" onClick={() => useFeedback.getState().open('problem')}>{tr('Report this problem', 'Zgłoś ten problem')}</button></div><Feedback /></main>;
  }
}
