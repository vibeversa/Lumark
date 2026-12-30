import React from 'react'
import ReactDOM from 'react-dom/client'
import { applyAndroidRuntimeClass } from './utils/platform'
import { installAndroidBackBridge } from './utils/androidBack'
import App from './App'
import './styles/fonts.css'
import './styles/print.css'

// Tag root element synchronously before React renders so Android-only styles
// apply on the first frame without layout flashing.
if (applyAndroidRuntimeClass()) {
  installAndroidBackBridge();
}

// Globally disable default browser context menu
window.addEventListener('contextmenu', (e) => {
  e.preventDefault();
});

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
