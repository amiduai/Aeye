import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App.js';
import { installDesktopBridge } from './bridge.js';
import './styles.css';

installDesktopBridge();

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
