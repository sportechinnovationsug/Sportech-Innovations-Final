import {createRoot} from 'react-dom/client';
import { initRuntimeMonitoring } from './utils/runtimeMonitor';
import App from './App.tsx';
import './index.css';

initRuntimeMonitoring();

createRoot(document.getElementById('root')!).render(<App />);
