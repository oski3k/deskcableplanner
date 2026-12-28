import '@fontsource/geist/400.css';
import '@fontsource/geist/500.css';
import '@fontsource/geist/600.css';
import '@fontsource/geist-mono/400.css';
import '@fontsource/geist-mono/500.css';
import { createRoot } from 'react-dom/client';
import { BRAND } from './config/brand';
import { startAnalytics } from './config/analytics';
import { start } from './state/store';
import { startTracking } from './state/tracking';
import './styles.css';
import './drawing.css';
import App from './ui/App';
import Crash from './ui/Crash';

document.title = BRAND.title;
// before start(), which takes the shared project out of the address
startTracking();
createRoot(document.getElementById('root')!).render(<Crash><App /></Crash>);
void start();
void startAnalytics();
