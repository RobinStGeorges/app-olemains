<script lang="ts">
  import { TiltDetector } from './tilt';
  import {
    answer as answerRound, begin, buildDeck, currentQuestion, newRound, pause, remainingMs, resume,
    shownQuestions, tick, updateSeen, type AnswerResult, type Round,
  } from './round';
  import { enterImmersive, exitImmersive, listenMotion, requestMotionPermission, vibrate } from './device';
  import { loadSeen, saveSeen, tiltOptions, type Settings } from './settings';
  import type { Theme } from './themes';
  import { go } from './route';

  let { theme, settings }: { theme: Theme; settings: Settings } = $props();

  type Ui = 'intro' | 'calibrating' | 'playing' | 'paused' | 'finished';
  let ui = $state<Ui>('intro');
  let round = $state.raw<Round | null>(null);
  let countdown = $state(3);
  let now = $state(Date.now());
  let flash = $state<{ kind: AnswerResult; n: number } | null>(null);
  let sensors = $state<'waiting' | 'ok' | 'none'>('waiting');

  let detector = new TiltDetector();
  let flashCount = 0;
  let resuming = $state(false);
  let stopMotion: (() => void) | null = null;
  let calibTimer: ReturnType<typeof setInterval> | null = null;
  let ticker: ReturnType<typeof setInterval> | null = null;

  const remaining = $derived(round ? Math.ceil(remainingMs(round, now) / 1000) : 60);
  const question = $derived(round ? currentQuestion(round) : '');
  const upIsCorrect = $derived(!settings.invert); // « haut = trouvé » sauf si les réglages inversent

  function clearTimers() {
    if (calibTimer) clearInterval(calibTimer);
    if (ticker) clearInterval(ticker);
    calibTimer = null;
    ticker = null;
  }

  function startMotion() {
    stopMotion?.();
    stopMotion = listenMotion((s) => {
      sensors = 'ok';
      const g = detector.feed(s.ax, s.ay, s.az, s.t);
      if (g && ui === 'playing') answer(g === 'up' ? 'correct' : 'pass');
    });
  }

  async function start() {
    detector = new TiltDetector(tiltOptions(settings));
    sensors = 'waiting';
    round = newRound(buildDeck(theme.questions, loadSeen(theme.id)));
    await requestMotionPermission();
    void enterImmersive(); // plein écran, paysage, écran allumé (si le téléphone l'accepte)
    startMotion();
    calibrate(false);
  }

  /** Compte à rebours de 3 s pour se placer ; la position neutre est mesurée pendant la dernière seconde. */
  function calibrate(isResume: boolean) {
    resuming = isResume;
    ui = 'calibrating';
    countdown = 3;
    clearTimers();
    const t0 = Date.now();
    let collecting = false;
    calibTimer = setInterval(() => {
      const elapsed = Date.now() - t0;
      countdown = Math.max(1, 3 - Math.floor(elapsed / 1000));
      if (!collecting && elapsed >= 2000) {
        detector.startCalibration();
        collecting = true;
      }
      if (elapsed >= 3000) {
        clearTimers();
        const ok = detector.endCalibration();
        if (!ok && sensors !== 'ok') sensors = 'none'; // aucun capteur : mode boutons
        launch();
      }
    }, 100);
  }

  function launch() {
    if (!round) return;
    const t = Date.now();
    round = resuming ? resume(round, t) : begin(round, t);
    now = t;
    ui = 'playing';
    ticker = setInterval(() => {
      if (!round) return;
      now = Date.now();
      const next = tick(round, now);
      if (next !== round) round = next;
      if (round.phase === 'finished') finish();
    }, 100);
  }

  function answer(result: AnswerResult) {
    if (ui !== 'playing' || !round) return;
    const next = answerRound(round, result, Date.now());
    if (next === round) return; // ignorée (trop rapprochée de la précédente)
    round = next;
    if (next.phase === 'finished') {
      finish();
      return;
    }
    flashCount += 1;
    const n = flashCount;
    flash = { kind: result, n };
    if (settings.vibration) vibrate(result === 'correct' ? 80 : [30, 40, 30]);
    setTimeout(() => {
      if (flash && flash.n === n) flash = null;
    }, 600);
  }

  function pauseGame() {
    if (ui !== 'playing' || !round) return;
    clearTimers();
    round = pause(round, Date.now());
    if (round.phase === 'finished') finish();
    else ui = 'paused';
  }

  function finish() {
    clearTimers();
    stopMotion?.();
    stopMotion = null;
    ui = 'finished';
    flash = null;
    if (round) saveSeen(theme.id, updateSeen(loadSeen(theme.id), shownQuestions(round), theme.questions.length));
    if (settings.vibration) vibrate([200, 100, 200]);
    void exitImmersive();
  }

  function quit() {
    clearTimers();
    stopMotion?.();
    stopMotion = null;
    void exitImmersive();
    go('#/');
  }

  // Nettoyage quand on quitte l'écran ; pause automatique si l'app passe en arrière-plan.
  $effect(() => {
    const onHide = () => {
      if (document.hidden) pauseGame();
    };
    document.addEventListener('visibilitychange', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      clearTimers();
      stopMotion?.();
      void exitImmersive();
    };
  });

  function onKey(e: KeyboardEvent) {
    if (ui !== 'playing') return;
    if (e.key === 'ArrowUp') answer(upIsCorrect ? 'correct' : 'pass');
    if (e.key === 'ArrowDown') answer(upIsCorrect ? 'pass' : 'correct');
  }
</script>

<svelte:window onkeydown={onKey} />

{#if ui === 'intro'}
  <div class="stack">
    <header class="row">
      <a class="fc-btn icon-btn" href="#/" aria-label="Retour aux thèmes">←</a>
      <h1>{theme.emoji} {theme.nom}</h1>
    </header>
    <div class="fc-card stack">
      <strong>{theme.consigne}</strong>
      <ol style="margin: 0; padding-left: 1.2rem; display: flex; flex-direction: column; gap: 0.4rem">
        <li>Pose le téléphone sur ton front, <strong>écran tourné vers les autres</strong>, bien droit.</li>
        <li>Les autres te font deviner le mot affiché, <strong>sans le prononcer</strong>.</li>
        <li>Trouvé ? Incline le téléphone vers le {upIsCorrect ? 'haut ⬆️' : 'bas ⬇️'} (+1 point). Tu passes ? Incline-le vers le {upIsCorrect ? 'bas ⬇️' : 'haut ⬆️'}.</li>
        <li>Tu as <strong>60 secondes</strong>.</li>
      </ol>
    </div>
    <button class="fc-btn fc-btn-primary fc-btn-block" type="button" onclick={start}>▶ Démarrer</button>
    <a class="fc-btn fc-btn-block" href="#/test">📡 Tester les capteurs</a>
  </div>
{:else if ui === 'calibrating'}
  <div class="stage" style:--theme={theme.couleur}>
    <div class="big-count">
      <p>{resuming ? 'On reprend !' : 'Prépare-toi !'}</p>
      <div class="n" aria-live="polite">{countdown}</div>
      <p>Place le téléphone sur ton front, écran vers les autres, et reste bien droit.</p>
    </div>
  </div>
{:else if (ui === 'playing' || ui === 'paused') && round}
  <div class="stage" style:--theme={theme.couleur}>
    <div class="hud">
      {#key round.correct}<div class="score" class:bump={round.correct > 0}>✓ {round.correct}</div>{/key}
      <div class="time" class:low={remaining <= 10} aria-label="Temps restant">{remaining}</div>
      <button type="button" aria-label="Pause" onclick={pauseGame}>⏸</button>
    </div>

    <div class="card" class:long={question.length > 26}>{question}</div>

    {#if sensors === 'none'}
      <p class="notice">Capteurs de mouvement indisponibles : utilise les boutons ci-dessous.</p>
    {/if}
    {#if settings.buttons || sensors === 'none'}
      <div class="manual">
        <button class="pass" type="button" onclick={() => answer('pass')}>⏭ Passer</button>
        <button class="ok" type="button" onclick={() => answer('correct')}>✓ Trouvé !</button>
      </div>
    {/if}

    {#if flash}
      {#key flash.n}
        <div class="flash {flash.kind}" aria-hidden="true">{flash.kind === 'correct' ? '✓ Trouvé !' : '⏭ Passé'}</div>
      {/key}
    {/if}

    {#if ui === 'paused'}
      <div class="overlay">
        <h1 style="font-size: 2.2rem">Pause</h1>
        <p style="margin: 0">Il reste {remaining} secondes.</p>
        <button class="fc-btn fc-btn-primary" type="button" onclick={() => calibrate(true)}>▶ Reprendre</button>
        <button class="fc-btn" type="button" onclick={quit}>Quitter la partie</button>
      </div>
    {/if}
  </div>
{:else if ui === 'finished' && round}
  <div class="stack">
    <div class="final" style:--theme={theme.couleur}>
      <div>Temps écoulé ! {theme.emoji}</div>
      <div class="score">{round.correct}</div>
      <div>point{round.correct > 1 ? 's' : ''}</div>
    </div>
    <div class="fc-card stats">
      <div><strong class="ok">{round.correct}</strong> bonne{round.correct > 1 ? 's' : ''} réponse{round.correct > 1 ? 's' : ''}</div>
      <div><strong class="pass">{round.passed}</strong> passée{round.passed > 1 ? 's' : ''}</div>
    </div>
    {#if round.answers.length > 0}
      <details class="fc-card">
        <summary style="cursor: pointer; font-weight: 600">Revoir les cartes</summary>
        <ul class="recap" style="margin-top: 0.5rem">
          {#each round.answers as a, i (i)}
            <li><span class={a.result === 'correct' ? 'ok' : 'pass'}>{a.result === 'correct' ? '✓' : '⏭'}</span><span>{a.question}</span></li>
          {/each}
        </ul>
      </details>
    {/if}
    <button class="fc-btn fc-btn-primary fc-btn-block" type="button" onclick={start}>🔁 Rejouer ({theme.nom})</button>
    <a class="fc-btn fc-btn-block" href="#/">Choisir un autre thème</a>
  </div>
{/if}
