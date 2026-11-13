import { mount } from 'svelte';
import { registerSW } from 'virtual:pwa-register';
import 'famille-core/theme.css';
import './app.css';
import { initTheme } from 'famille-core';
import App from './App.svelte';
import { needRefresh, setUpdater } from './lib/update';

// Cette app n'utilise ni compte ni base de données : tout se passe sur le téléphone.
// Elle partage seulement la charte graphique (thème clair / sombre) du portail.
initTheme();

const updateSW = registerSW({
  onNeedRefresh() {
    needRefresh.set(true);
  },
});
setUpdater(() => updateSW(true));

mount(App, { target: document.getElementById('app')! });
