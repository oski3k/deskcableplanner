import '@fontsource/barlow/400.css';
import '@fontsource/barlow/500.css';
import '@fontsource/barlow/600.css';
import '@fontsource/barlow-semi-condensed/500.css';
import '@fontsource/barlow-semi-condensed/600.css';
import { createRoot } from 'react-dom/client';
import { BRAND } from './config/brand';
import { start } from './state/store';
import './styles.css';
import App from './ui/App';

document.title = BRAND.name;
createRoot(document.getElementById('root')!).render(<App />);
void start();
