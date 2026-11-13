<script lang="ts">
  import { route } from './lib/route';
  import { findTheme } from './lib/themes';
  import { loadSettings, saveSettings, type Settings } from './lib/settings';
  import Home from './lib/Home.svelte';
  import Play from './lib/Play.svelte';
  import Reglages from './lib/Reglages.svelte';
  import Test from './lib/Test.svelte';
  import UpdateBanner from './lib/UpdateBanner.svelte';

  let settings = $state<Settings>(loadSettings());

  function update(s: Settings) {
    settings = s;
    saveSettings(s);
  }
</script>

<UpdateBanner />

{#if $route.name === 'play'}
  {@const theme = findTheme($route.themeId)}
  {#if theme}
    {#key theme.id}
      <Play {theme} {settings} />
    {/key}
  {:else}
    <Home />
  {/if}
{:else if $route.name === 'test'}
  <Test {settings} onChange={update} />
{:else if $route.name === 'settings'}
  <Reglages {settings} onChange={update} />
{:else}
  <Home />
{/if}
