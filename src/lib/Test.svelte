<script lang="ts">
  import { TiltDetector } from './tilt';
  import { listenMotion, requestMotionPermission, vibrate } from './device';
  import { tiltOptions, type Settings } from './settings';

  let { settings, onChange }: { settings: Settings; onChange: (s: Settings) => void } = $props();

  let detector = new TiltDetector();
  let status = $state<'waiting' | 'ok' | 'none'>('waiting');
  let raw = $state({ ax: 0, ay: 0, az: 0 });
  let delta = $state(0);
  let absolute = $state<number | null>(null);
  let last = $state('');
  let countdown = $state(0);
  let calibrated = $state(false);

  const trigger = $derived(tiltOptions(settings).triggerDeg ?? 32);
  // jauge de −60° à +60° ; position du curseur en %
  const pos = (deg: number) => 50 + (Math.max(-60, Math.min(60, deg)) / 120) * 100;

  $effect(() => {
    detector = new TiltDetector(tiltOptions(settings));
    if (calibrated) detector.setNeutral(0);
    let timer: ReturnType<typeof setTimeout> | null = null;
    let stop: (() => void) | null = null;
    void requestMotionPermission().then(() => {
      stop = listenMotion((s) => {
        status = 'ok';
        raw = { ax: s.ax, ay: s.ay, az: s.az };
        const g = detector.feed(s.ax, s.ay, s.az, s.t);
        absolute = detector.angle;
        delta = detector.delta;
        if (g) {
          last = g === 'up' ? '⬆️ Haut détecté' : '⬇️ Bas détecté';
          if (settings.vibration) vibrate(60);
          if (timer) clearTimeout(timer);
          timer = setTimeout(() => (last = ''), 1200);
        }
      });
    });
    const wait = setTimeout(() => {
      if (status === 'waiting') status = 'none';
    }, 1500);
    return () => {
      stop?.();
      clearTimeout(wait);
      if (timer) clearTimeout(timer);
    };
  });

  function calibrate() {
    countdown = 3;
    const id = setInterval(() => {
      countdown -= 1;
      if (countdown <= 0) {
        clearInterval(id);
        detector.setNeutral(detector.angle ?? 0);
        calibrated = true;
      }
    }, 1000);
  }
</script>

<div class="stack">
  <header class="row">
    <a class="fc-btn icon-btn" href="#/" aria-label="Retour">←</a>
    <h1>📡 Test des capteurs</h1>
  </header>

  {#if status === 'none'}
    <div class="fc-card stack">
      <strong class="fc-error">Aucun signal des capteurs de mouvement.</strong>
      <p style="margin: 0">Sur ordinateur c'est normal. Sur téléphone : Chrome ⋮ → Paramètres → Paramètres des sites → <em>Capteurs de mouvement</em> → autoriser, puis recharge la page.</p>
      <p style="margin: 0" class="fc-muted">En attendant, le jeu reste jouable avec les boutons à l'écran.</p>
    </div>
  {:else if status === 'waiting'}
    <p class="fc-muted">Recherche des capteurs…</p>
  {:else}
    <p class="ok" style="margin: 0">✓ Capteurs détectés.</p>
  {/if}

  <div class="fc-card stack">
    <p style="margin: 0">1. Tiens le téléphone <strong>comme sur ton front</strong> (écran à la verticale). 2. Appuie sur « Calibrer ». 3. Incline vers le haut puis vers le bas.</p>
    <button class="fc-btn fc-btn-block" type="button" onclick={calibrate} disabled={countdown > 0}>
      {countdown > 0 ? `Ne bouge plus… ${countdown}` : calibrated ? 'Recalibrer (3 s)' : 'Calibrer (3 s)'}
    </button>

    <div class="gauge" aria-hidden="true">
      <div class="zone" style:left="0%" style:width="{pos(-trigger)}%"></div>
      <div class="zone" style:left="{pos(trigger)}%" style:right="0"></div>
      <div class="mark" style:left="{pos(0)}%"></div>
      <div class="needle" style:left="{pos(calibrated ? delta : 0)}%"></div>
    </div>
    <div class="row spread fc-muted"><span>⬇️ bas</span><span>neutre</span><span>haut ⬆️</span></div>

    <div class="center" style="min-height: 2.4rem; font-size: 1.6rem; font-weight: 800">{last}</div>
    <div class="mono fc-muted">
      écart : {calibrated ? delta.toFixed(0) : '—'}° · angle : {absolute === null ? '—' : absolute.toFixed(0)}°<br />
      x {raw.ax.toFixed(1)} · y {raw.ay.toFixed(1)} · z {raw.az.toFixed(1)}
    </div>
  </div>

  <div class="fc-card stack">
    <div class="checks">
      <label>
        <input type="checkbox" checked={settings.invert} onchange={() => onChange({ ...settings, invert: !settings.invert })} />
        <span>Inverser haut / bas<br /><span class="fc-muted">À cocher si le sens te semble à l'envers.</span></span>
      </label>
    </div>
    <div class="segmented" role="group" aria-label="Sensibilité">
      {#each ['douce', 'normale', 'ferme'] as s (s)}
        <button class="fc-btn" class:on={settings.sensitivity === s} type="button" onclick={() => onChange({ ...settings, sensitivity: s as Settings['sensitivity'] })}>
          {s.charAt(0).toUpperCase() + s.slice(1)}
        </button>
      {/each}
    </div>
    <p class="fc-muted" style="margin: 0">Sensibilité : « douce » se déclenche pour un petit mouvement, « ferme » demande une inclinaison plus franche.</p>
  </div>
</div>
