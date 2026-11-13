<script lang="ts">
  import type { Settings } from './settings';

  let { settings, onChange }: { settings: Settings; onChange: (s: Settings) => void } = $props();
  const levels: { id: Settings['sensitivity']; label: string }[] = [
    { id: 'douce', label: 'Douce' },
    { id: 'normale', label: 'Normale' },
    { id: 'ferme', label: 'Ferme' },
  ];
</script>

<div class="stack">
  <header class="row">
    <a class="fc-btn icon-btn" href="#/" aria-label="Retour">←</a>
    <h1>⚙️ Réglages</h1>
  </header>
  <p class="fc-muted" style="margin: 0">Ces réglages sont propres à ce téléphone.</p>

  <section class="fc-card stack">
    <h2>Mouvements</h2>
    <div class="checks">
      <label>
        <input type="checkbox" checked={settings.invert} onchange={() => onChange({ ...settings, invert: !settings.invert })} />
        <span>Inverser haut / bas<br /><span class="fc-muted">Par défaut : haut = trouvé, bas = passer.</span></span>
      </label>
    </div>
    <div class="segmented" role="group" aria-label="Sensibilité">
      {#each levels as l (l.id)}
        <button class="fc-btn" class:on={settings.sensitivity === l.id} type="button" onclick={() => onChange({ ...settings, sensitivity: l.id })}>{l.label}</button>
      {/each}
    </div>
    <a class="link-btn" href="#/test" style="align-self: flex-start">Tester les capteurs</a>
  </section>

  <section class="fc-card stack">
    <h2>Confort</h2>
    <div class="checks">
      <label>
        <input type="checkbox" checked={settings.vibration} onchange={() => onChange({ ...settings, vibration: !settings.vibration })} />
        <span>Vibration à chaque action</span>
      </label>
      <label>
        <input type="checkbox" checked={settings.buttons} onchange={() => onChange({ ...settings, buttons: !settings.buttons })} />
        <span>Afficher les boutons « Trouvé / Passer »<br /><span class="fc-muted">Utile pour jouer sans capteurs. Ils s'affichent automatiquement si les capteurs sont indisponibles.</span></span>
      </label>
    </div>
  </section>
</div>
