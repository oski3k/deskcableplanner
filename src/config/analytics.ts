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

export async function startAnalytics(): Promise<void> {
  if (!import.meta.env.PROD || typeof window === 'undefined') return;
  try {
    const [{ initializeApp }, { getAnalytics, isSupported }] = await Promise.all([
      import('firebase/app'),
      import('firebase/analytics'),
    ]);
    if (!(await isSupported())) return;
    getAnalytics(initializeApp(firebaseConfig));
  } catch {
    // Blocked by an ad blocker or offline: the app works the same without it.
  }
}
