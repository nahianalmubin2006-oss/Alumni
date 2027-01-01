import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import {playOpening} from './opening';
import {watchInstall} from './utils/install';

watchInstall();
void playOpening(() => createRoot(document.getElementById('root')!).render(<App />));
