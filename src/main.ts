import '@fontsource-variable/schibsted-grotesk'
import './app.css'
import { initApp } from './app'
import { listenForFiles } from './drop'
import { applyTheme, createHome } from './home'

applyTheme()
initApp(document.getElementById('app')!, createHome())
listenForFiles()

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  void navigator.serviceWorker.register('sw.js').then(async () => {
    const ready = await navigator.serviceWorker.ready
    setTimeout(() => ready.active?.postMessage('cache-all'), 4000)
  }).catch((e) => console.warn('Offline mode is unavailable', e))
}
