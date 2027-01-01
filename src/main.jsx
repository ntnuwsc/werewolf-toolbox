import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import './toolbox.css';
import App from './App.jsx';
import { TEST } from './lib/env';

// 開過一次之後，沒有網路也能打開
if (!TEST && 'serviceWorker' in navigator && window.location.protocol.startsWith('http') && !import.meta.env.DEV) navigator.serviceWorker.register('sw.js').catch(() => {});

createRoot(document.getElementById('root')).render(<StrictMode><App /></StrictMode>);
