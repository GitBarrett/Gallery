<script setup lang="ts">
// Hero of the home (US-24.1, US-24.5, Main mockup, 07 § Hero de la home): the fixed capture across the whole width, under
// the transparent header; fireflies and moon dust floating on it (Q123), a scrim for the text at the bottom left and a
// fade into the page; title, two calls to action and the credit of its author, linked to its page. The image is the
// LCP: priority.
import type { HomeResponse } from '~~/shared/contracts/photos'
import { heroParticles } from './hero-particles'

// Static hero (Adrien, 27/11/2026, Q99): a fixed screenshot in public/hero/ instead of the capture of the API; the
// dynamic hero is kept below in comments, to bring back with the admin choice (T-53b).
defineProps<{ hero: HomeResponse['hero'] }>()
const { t } = useI18n()
const localePath = useLocalePath()
// Author of the fixed screenshot (Q99, Q123): change it with the image
const HERO_AUTHOR = 'AshBarrett'
const particles = heroParticles()
// const focal = computed(() => {
//   const h = props.hero
//   return h ? `${(h.focalX ?? 0.5) * 100}% ${(h.focalY ?? 0.5) * 100}%` : undefined
// })
</script>

<template>
  <section class="hero" aria-labelledby="home-title">
    <!-- Dynamic hero (Q99):
    <UiWowImage
      v-if="hero"
      :photo-id="hero.id"
      alt=""
      :width="hero.width"
      :height="hero.height"
      priority
      sizes="100vw"
      class="image"
      :style="{ '&#45;-focal': focal }"
    />
    -->
    <!-- The picture and the particles share one 16:9 frame (4:5 on phones), so a particle stays on its place in the image -->
    <div class="media" aria-hidden="true">
      <div class="stage">
        <!-- Phones: a 4:5 centre crop (30 KB against 84 KB for the 1280w), the hero being taller than wide (T-57k) -->
        <picture>
          <source media="(max-width: 720px)" srcset="/hero/home-720.webp" />
          <img
            src="/hero/home-2560.webp"
            srcset="/hero/home-1280.webp 1280w, /hero/home-2560.webp 2560w"
            sizes="100vw"
            width="2560"
            height="1440"
            alt=""
            fetchpriority="high"
          />
        </picture>
        <div class="god-rays">
          <span class="moon-halo"></span>
          <span class="god-ray ray-left"></span>
          <span class="god-ray ray-center"></span>
          <span class="god-ray ray-right"></span>
        </div>
        <div class="particles">
          <span
            v-for="(f, i) in particles.fireflies"
            :key="`f${i}`"
            class="firefly"
            :class="f.warm ? 'warm' : 'cool'"
            :style="{
              '--x': f.x,
              '--y': f.y,
              '--size': f.size,
              '--dx': f.dx,
              '--duration': f.duration,
              '--delay': f.delay,
              '--blink': f.blink,
            }"
          >
            <span class="glow"></span>
          </span>
          <span
            v-for="(d, i) in particles.dust"
            :key="`d${i}`"
            class="dust"
            :style="{ '--x': d.x, '--y': d.y, '--size': d.size, '--duration': d.duration, '--delay': d.delay }"
          ></span>
        </div>
      </div>
    </div>
    <span class="scrim" aria-hidden="true"></span>
    <div class="text">
      <h1 id="home-title" class="title">{{ t('home.hero.title') }}</h1>
      <p class="lead">{{ t('home.hero.lead') }}</p>
      <div class="actions">
        <UiButton :to="localePath('/upload')" size="lg">{{ t('home.hero.upload') }}</UiButton>
        <UiButton :to="localePath('/explore')" variant="secondary" size="lg">{{ t('home.hero.explore') }}</UiButton>
      </div>
      <!-- Dynamic credit (Q99):
      <p v-if="hero" class="credit">
        {{ t('home.hero.credit', { title: hero.title }) }}
        <NuxtLink :to="localePath(`/p/${hero.id}`)">{{ hero.author.username }}</NuxtLink>
      </p>
      -->
      <p class="credit">
        <i18n-t keypath="home.hero.staticCredit" tag="span">
          <template #author>
            <NuxtLink :to="localePath(`/u/${HERO_AUTHOR}`)">{{ HERO_AUTHOR }}</NuxtLink>
          </template>
        </i18n-t>
      </p>
    </div>
  </section>
</template>

<style scoped>
/* The text stays in the content column, so it lines up with the other blocks; only the picture, the particles and the
   scrim cross the whole width (100vw, centred on the column; the layout clips the horizontal overflow) */
.hero {
  position: relative;
  display: flex;
  align-items: flex-end;
  min-height: 50svh; /* the first captures show above the fold (Q108) */
  margin-top: calc(-1 * var(--space-4));
  background: linear-gradient(160deg, var(--color-surface-raised) 0%, var(--color-bg) 70%);
}

/* The frame: the image covers it as object-fit: cover does, centred, so that the particles follow the image */
.media {
  position: absolute;
  inset: 0 auto 0 50%;
  width: 100vw;
  translate: -50% 0;
  overflow: hidden;
  container-type: size;
}

.stage {
  position: absolute;
  top: 50%;
  left: 50%;
  translate: -50% -50%;
  width: max(100cqw, 100cqh * 16 / 9);
  aspect-ratio: 16 / 9;
}

.stage img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  max-width: none; /* the global img rule would cap it at the column */
}

.god-rays,
.particles {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.god-rays {
  overflow: hidden;
  filter: blur(22px);
  mix-blend-mode: screen;
}

/* Anchored on BEAM_TOP (28%, 8%) from hero-particles.ts of /hero/home-2560.webp */
/* stylelint-disable scale-unlimited/declaration-strict-value */
.moon-halo {
  position: absolute;
  top: -4%;
  left: 14%;
  width: 28%;
  height: 36%;
  border-radius: 50%;
  background: radial-gradient(circle at 50% 45%, var(--color-firefly-cool-halo) 0%, transparent 72%);
  opacity: 0.7;
  animation: ls-halo 7s ease-in-out infinite;
}

.god-ray {
  position: absolute;
  top: 7%;
  left: 22%;
  width: 12%;
  height: 56%;
  transform-origin: 50% 0%;
  border-radius: 40% 40% 50% 50%;
  background: linear-gradient(
    180deg,
    var(--color-firefly-cool-halo) 0%,
    var(--color-moondust-halo) 48%,
    transparent 95%
  );
  opacity: 0.35;
  will-change: transform, opacity;
}

.ray-left {
  width: 9%;
  transform: rotate(16deg);
  animation: ls-ray-sway-a 8.5s ease-in-out infinite;
}

.ray-center {
  width: 14%;
  transform: rotate(-4deg);
  animation: ls-ray-sway-b 10s ease-in-out infinite;
}

.ray-right {
  width: 10%;
  transform: rotate(-28deg);
  animation: ls-ray-sway-c 9.5s ease-in-out infinite;
}
/* stylelint-enable scale-unlimited/declaration-strict-value */

@keyframes ls-halo {
  0%,
  100% {
    opacity: 0.45;
    transform: scale(0.95);
  }

  50% {
    opacity: 0.85;
    transform: scale(1.08);
  }
}

@keyframes ls-ray-sway-a {
  0%,
  100% {
    opacity: 0.2;
    transform: rotate(14deg) scaleX(0.92);
  }

  50% {
    opacity: 0.48;
    transform: rotate(18deg) scaleX(1.08);
  }
}

@keyframes ls-ray-sway-b {
  0%,
  100% {
    opacity: 0.28;
    transform: rotate(-6deg) scaleX(0.94);
  }

  50% {
    opacity: 0.58;
    transform: rotate(-2deg) scaleX(1.06);
  }
}

@keyframes ls-ray-sway-c {
  0%,
  100% {
    opacity: 0.18;
    transform: rotate(-30deg) scaleX(0.9);
  }

  50% {
    opacity: 0.44;
    transform: rotate(-26deg) scaleX(1.08);
  }
}

/* Positions in % of the 16:9 frame (Q123); on phones, of the 4:5 crop that keeps 27.5 % to 72.5 % of the width */
.firefly,
.dust {
  position: absolute;
  left: calc(var(--x) * 1%);
  top: calc(var(--y) * 1%);
  will-change: transform, opacity;
}

.firefly {
  animation-name: ls-float;
  animation-timing-function: linear;
  animation-iteration-count: infinite;
  animation-duration: calc(var(--duration) * 1s);
  animation-delay: calc(var(--delay) * 1s);
}

.glow {
  display: block;
  width: calc(var(--size) * 1px);
  height: calc(var(--size) * 1px);
  border-radius: 50%;
  animation-name: ls-blink;
  animation-timing-function: ease-in-out;
  animation-iteration-count: infinite;
  animation-duration: calc(var(--blink) * 1s);
}

/* The halo is sized by each particle, so the shadows cannot be a token: only their colours are */
/* stylelint-disable scale-unlimited/declaration-strict-value */
.firefly.warm .glow {
  background: var(--color-firefly-warm);
  box-shadow:
    0 0 calc(var(--size) * 2px) var(--color-firefly-warm-halo),
    0 0 calc(var(--size) * 5px) var(--color-firefly-warm-halo);
}

.firefly.cool .glow {
  background: var(--color-firefly-cool);
  box-shadow:
    0 0 calc(var(--size) * 2px) var(--color-firefly-cool-halo),
    0 0 calc(var(--size) * 5px) var(--color-firefly-cool-halo);
}
/* stylelint-enable scale-unlimited/declaration-strict-value */

.dust {
  width: calc(var(--size) * 1px);
  height: calc(var(--size) * 1px);
  border-radius: 50%;
  background: var(--color-moondust);
  box-shadow: 0 0 calc(var(--size) * 3px) var(--color-moondust-halo);
  animation-name: ls-dust;
  animation-timing-function: linear;
  animation-iteration-count: infinite;
  animation-duration: calc(var(--duration) * 1s);
  animation-delay: calc(var(--delay) * 1s);
}

@keyframes ls-float {
  0% {
    transform: translate3d(0, 0, 0);
    opacity: 0;
  }

  12% {
    opacity: 1;
  }

  50% {
    transform: translate3d(calc(var(--dx) * 1px), -70px, 0);
  }

  88% {
    opacity: 0.9;
  }

  100% {
    transform: translate3d(calc(var(--dx) * -0.6px), -150px, 0);
    opacity: 0;
  }
}

@keyframes ls-blink {
  0%,
  100% {
    opacity: 0.35;
  }

  50% {
    opacity: 1;
  }
}

@keyframes ls-dust {
  0% {
    transform: translate3d(0, 0, 0);
    opacity: 0;
  }

  15% {
    opacity: 0.8;
  }

  85% {
    opacity: 0.6;
  }

  100% {
    transform: translate3d(40px, 190px, 0);
    opacity: 0;
  }
}

/* Still particles for people who ask for less motion (Q123) */
@media (prefers-reduced-motion: reduce) {
  .moon-halo,
  .god-ray,
  .firefly,
  .glow,
  .dust {
    animation: none;
  }

  .moon-halo,
  .god-ray {
    opacity: 0.25;
  }

  .firefly,
  .dust {
    opacity: 0.55;
  }
}

.scrim {
  position: absolute;
  inset: 0 auto 0 50%;
  width: 100vw;
  translate: -50% 0;
  background:
    radial-gradient(ellipse 62% 58% at 0% 100%, var(--color-veil-side) 0%, var(--color-veil-mid) 45%, transparent 78%),
    linear-gradient(180deg, var(--color-veil-top) 0, transparent 120px, transparent 74%, var(--color-bg) 100%);
}

.text {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  width: 100%;
  max-width: var(--content-max);
  margin: 0 auto;

  /* Never under the header laid over the hero: its bar is a control and two paddings high. No side padding: the column
     already has it, as for the other blocks */
  padding: calc(var(--control-md) + 2 * var(--space-2) + env(safe-area-inset-top) + var(--space-4)) 0 var(--space-8);
}

.title {
  max-width: 14ch;
  margin: 0;
  color: var(--color-white);
  font-family: var(--font-display);
  font-size: var(--text-4xl);
  line-height: var(--leading-tight);
}

@media (width >= 768px) {
  .title {
    font-size: var(--text-5xl);
  }
}

.lead {
  max-width: 46ch;
  margin: 0;
  color: var(--color-white);
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-3);
}

/* Side by side on a phone too: half of the width each, a smaller text (UiButton's classes, to beat its size) */
@media (width < 768px) {
  .actions {
    flex-wrap: nowrap;
    gap: var(--space-2);
  }

  .actions > .button.lg {
    flex: 1 1 0;
    min-width: 0;
    padding: 0 var(--space-2);
    font-size: var(--text-md);
    white-space: nowrap;
  }
}

/* Phones: the 4:5 crop of the image, and particles placed on it (Q123) */
@media (width <= 720px) {
  .stage {
    width: max(100cqw, 100cqh * 4 / 5);
    aspect-ratio: 4 / 5;
  }

  .firefly,
  .dust {
    left: calc((var(--x) - 27.5) / 0.45 * 1%);
  }
}

/* Always on a dark background (07 § Hero) */
.credit {
  align-self: flex-start;
  margin: 0;
  padding: 0 var(--space-2);
  border-radius: var(--radius-sm);
  background: var(--color-veil-max);
  color: var(--color-text-soft);
  font-size: var(--text-sm);
}

.credit a {
  display: inline-flex;
  align-items: center;
  min-height: var(--control-md);
}
</style>
