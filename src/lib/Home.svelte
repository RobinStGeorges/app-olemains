<script lang="ts">
  import { THEMES } from './themes';
</script>

<div class="stack">
  <header class="row spread">
    <div class="row">
      <a class="fc-btn icon-btn" href="/" aria-label="Retour au portail">←</a>
      <h1>🤳 Olé Mains</h1>
    </div>
    <a class="fc-btn icon-btn" href="#/reglages" aria-label="Réglages">⚙️</a>
  </header>

  <p class="fc-muted" style="margin: 0">Choisis un thème : pose le téléphone sur ton front et fais-toi deviner le mot en 60 secondes !</p>

  <div class="tiles">
    {#each THEMES as t (t.id)}
      <a class="tile" href={`#/jouer/${t.id}`} style:--tile-color={t.couleur}>
        <span class="e" aria-hidden="true">{t.emoji}</span>
        <span>
          <span class="n">{t.nom}</span><br />
          <span class="d">{t.description}</span>
        </span>
      </a>
    {/each}
  </div>

  <a class="fc-btn fc-btn-block" href="#/test">📡 Tester les capteurs</a>
</div>
