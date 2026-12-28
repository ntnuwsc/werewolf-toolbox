import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import './toolbox.css';
import App from './App.jsx';

// 開過一次之後，沒有網路也能打開
if ('serviceWorker' in navigator && window.location.protocol.startsWith('http') && !import.meta.env.DEV) navigator.serviceWorker.register('sw.js').catch(() => {});

createRoot(document.getElementById('root')).render(<StrictMode><App /></StrictMode>);
