import './utils/emailReturnStart';
import {createRoot} from 'react-dom/client';
import { initRuntimeMonitoring } from './utils/runtimeMonitor';
import { installStaleDeployHandler } from './utils/staleDeployReload';
import App from './App.tsx';
import './index.css';

installStaleDeployHandler();
initRuntimeMonitoring();

createRoot(document.getElementById('root')!).render(<App />);
