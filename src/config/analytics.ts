// Google Analytics through Firebase. Runs only in a production build, loaded
// after the app starts so it never slows the first paint. The web config is
// public by design: it identifies the project, it grants no access.
const firebaseConfig = {
  apiKey: 'AIzaSyCKrq9i-aYdYU7iDCK1Ohbxb1XxrsA8Qls',
  authDomain: 'deskcableplanner.firebaseapp.com',
  projectId: 'deskcableplanner',
  storageBucket: 'deskcableplanner.firebasestorage.app',
  messagingSenderId: '836332963299',
  appId: '1:836332963299:web:4da0ace37884debcb1ccd6',
  measurementId: 'G-QYXZ9JRJG7',
};

export type Params = Record<string, string | number>;
let send: ((name: string, params: Params) => void) | null = null, off = false;
/** Events from before analytics has loaded wait here. */
const queue: [string, Params][] = [];

/** Records an event. Never pass anything the user typed. */
export function track(name: string, params: Params = {}): void {
  if (off || !import.meta.env.PROD) return;
  if (send) send(name, params);
  else if (queue.length < 100) queue.push([name, params]);
}

export async function startAnalytics(): Promise<void> {
  if (!import.meta.env.PROD || typeof window === 'undefined') return;
  try {
    const [{ initializeApp }, { initializeAnalytics, isSupported, logEvent }] = await Promise.all([
      import('firebase/app'),
      import('firebase/analytics'),
    ]);
    if (!(await isSupported())) { off = true; return; }
    // A shared link holds the whole project in its fragment (#p=...), so the
    // page address sent to Google is cut to origin and path, and no automatic
    // page views are sent that could carry the full address.
    const clean = (url: string) => { try { const u = new URL(url); return u.origin + u.pathname; } catch { return ''; } };
    const page_location = clean(location.href);
    const page_referrer = clean(document.referrer);
    const analytics = initializeAnalytics(initializeApp(firebaseConfig), {
      config: { send_page_view: false, page_location, page_referrer },
    });
    send = (name, params) => logEvent(analytics, name as string, params);
    logEvent(analytics, 'page_view', { page_location, page_referrer });
    for (const [name, params] of queue.splice(0)) send(name, params);
  } catch {
    // Blocked by an ad blocker or offline: the app works the same without it.
    off = true;
    queue.length = 0;
  }
}
