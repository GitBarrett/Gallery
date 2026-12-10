<script setup lang="ts">
// Action-bar icons of the WoW identity kit (docs/design/Identite.dc.html § 1): framed, painted, no game asset.
// shortcut: the gradient defs are repeated in each icon, fine for a few icons per page; move them to the layout when a page shows many.
export type KitIconName =
  | 'explore'
  | 'upload'
  | 'like'
  | 'comment'
  | 'share'
  | 'download'
  | 'collections'
  | 'contests'
  | 'leaderboard'
  | 'notifications'
  | 'profile'
  | 'report'
  | 'settings'
  | 'bug-report'
  | 'search'
  | 'game-version'
// lg: 68 px, the action bar of the kit; sm: 30 px, the header. An empty label makes the icon decorative (the text names it).
defineProps<{ name: KitIconName; label?: string; size?: 'lg' | 'sm' }>()
</script>

<template>
  <span
    :class="['frame', size === 'sm' && 'sm']"
    :role="label ? 'img' : undefined"
    :aria-label="label || undefined"
    :aria-hidden="label ? undefined : 'true'"
  >
    <svg class="art" viewBox="0 0 32 32" focusable="false" aria-hidden="true">
      <defs>
        <linearGradient id="mk-y" gradientUnits="userSpaceOnUse" x1="0" y1="1" x2="0" y2="27">
          <stop offset="0" stop-color="#FFF27A" />
          <stop offset="0.35" stop-color="#FFD100" />
          <stop offset="0.8" stop-color="#FF9A00" />
          <stop offset="1" stop-color="#FF7A00" />
        </linearGradient>
        <linearGradient id="mk-w" gradientUnits="userSpaceOnUse" x1="0" y1="1" x2="0" y2="27">
          <stop offset="0" stop-color="#FFFFFF" />
          <stop offset="0.5" stop-color="#E6EAF0" />
          <stop offset="1" stop-color="#AEB6C2" />
        </linearGradient>
        <linearGradient id="ig-gold" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#FFF0A8" />
          <stop offset="0.5" stop-color="#E8B54A" />
          <stop offset="1" stop-color="#7A4E0E" />
        </linearGradient>
        <linearGradient id="ig-steel" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#F4F6FA" />
          <stop offset="0.5" stop-color="#AEB6C4" />
          <stop offset="1" stop-color="#3E4656" />
        </linearGradient>
        <linearGradient id="ig-red" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#FF9A8A" />
          <stop offset="0.5" stop-color="#D0302A" />
          <stop offset="1" stop-color="#5E0E0A" />
        </linearGradient>
        <linearGradient id="ig-blue" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#BFE6FF" />
          <stop offset="0.5" stop-color="#3D9BFF" />
          <stop offset="1" stop-color="#0E2E6E" />
        </linearGradient>
        <linearGradient id="ig-purple" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#F0C8FF" />
          <stop offset="0.5" stop-color="#A335EE" />
          <stop offset="1" stop-color="#3E0E66" />
        </linearGradient>
        <linearGradient id="ig-parch" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#FFF8E0" />
          <stop offset="0.5" stop-color="#E6CF96" />
          <stop offset="1" stop-color="#9A7A40" />
        </linearGradient>
        <linearGradient id="ig-wood" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#D49A5E" />
          <stop offset="0.5" stop-color="#7A4A22" />
          <stop offset="1" stop-color="#341C08" />
        </linearGradient>
      </defs>
      <g v-if="name === 'explore'">
        <circle
          cx="16"
          cy="16"
          r="12.5"
          fill="url(#ig-gold)"
          stroke="#2A1A0A"
          stroke-width="0.7"
          stroke-linejoin="round"
        />
        <circle
          cx="16"
          cy="16"
          r="9.2"
          fill="url(#ig-parch)"
          stroke="#2A1A0A"
          stroke-width="0.7"
          stroke-linejoin="round"
        />
        <path d="M16 7.5l3 8.5h-6Z" fill="url(#ig-red)" stroke="#2A1A0A" stroke-width="0.7" stroke-linejoin="round" />
        <path d="M13 16h6l-3 8.5Z" fill="url(#ig-steel)" stroke="#2A1A0A" stroke-width="0.7" stroke-linejoin="round" />
        <circle
          cx="16"
          cy="16"
          r="1.7"
          fill="url(#ig-gold)"
          stroke="#2A1A0A"
          stroke-width="0.7"
          stroke-linejoin="round"
        />
      </g>
      <g v-if="name === 'upload'">
        <path
          d="M26 3C15.5 5 9.5 13 7.2 23.2l3.2 1C13.5 15 19.5 9 26 3Z"
          fill="url(#ig-parch)"
          stroke="#2A1A0A"
          stroke-width="0.7"
          stroke-linejoin="round"
        />
        <path d="M24 5.5C18 10 13 16 9.6 23.5" stroke="#8a6a3a" stroke-width="0.9" fill="none" />
        <path
          d="M7.2 23.2L5 29.5l5.4-5.3Z"
          fill="url(#ig-steel)"
          stroke="#2A1A0A"
          stroke-width="0.7"
          stroke-linejoin="round"
        />
      </g>
      <g v-if="name === 'like'">
        <path
          d="M16 28s-11-6.5-13.3-13.2A6.8 6.8 0 0 1 16 9.5a6.8 6.8 0 0 1 13.3 5.3C27 21.5 16 28 16 28Z"
          fill="url(#ig-red)"
          stroke="#2A1A0A"
          stroke-width="0.7"
          stroke-linejoin="round"
        />
        <ellipse cx="10" cy="12.5" rx="3" ry="1.8" fill="#FFFFFF" opacity="0.45" transform="rotate(-30 10 12.5)" />
      </g>
      <g v-if="name === 'comment'">
        <path
          d="M5 6.5h22v14H14.5l-6.5 5.5v-5.5H5Z"
          fill="url(#ig-parch)"
          stroke="#2A1A0A"
          stroke-width="0.7"
          stroke-linejoin="round"
        />
        <path d="M9.5 11.5h13 M9.5 15.5h9" stroke="#7a5a2a" stroke-width="1.6" stroke-linecap="round" />
      </g>
      <g v-if="name === 'share'">
        <path
          d="M16 3.5c6 0 9.5 5.6 9.5 12.5S22 28.5 16 28.5 6.5 22.9 6.5 16 10 3.5 16 3.5Z"
          fill="url(#ig-purple)"
          stroke="#2A1A0A"
          stroke-width="0.7"
          stroke-linejoin="round"
        />
        <path
          d="M16 8c3.2 0 5 3.6 5 8s-1.8 8-5 8-5-3.6-5-8 1.8-8 5-8Z"
          fill="url(#ig-blue)"
          stroke="#2A1A0A"
          stroke-width="0.7"
          stroke-linejoin="round"
        />
        <path
          d="M13.5 12c1.5-2 4.5-1.5 4.8 1 .3 2.5-3 3-3 5.5"
          stroke="#FFFFFF"
          stroke-width="1.1"
          fill="none"
          opacity="0.7"
          stroke-linecap="round"
        />
      </g>
      <g v-if="name === 'download'">
        <path
          d="M4 14.5c0-6 4.5-9 12-9s12 3 12 9Z"
          fill="url(#ig-wood)"
          stroke="#2A1A0A"
          stroke-width="0.7"
          stroke-linejoin="round"
        />
        <path d="M4 14.5h24V27H4Z" fill="url(#ig-wood)" stroke="#2A1A0A" stroke-width="0.7" stroke-linejoin="round" />
        <path
          d="M4 16.5h24v2.2H4Z M8.5 6.8h2.4V27H8.5Z M21.1 6.8h2.4V27h-2.4Z"
          fill="url(#ig-gold)"
          stroke="#2A1A0A"
          stroke-width="0.7"
          stroke-linejoin="round"
        />
        <path d="M14 15h4v5.5h-4Z" fill="url(#ig-gold)" stroke="#2A1A0A" stroke-width="0.7" stroke-linejoin="round" />
      </g>
      <g v-if="name === 'collections'">
        <path
          d="M9 21.5h17V28H9a3.25 3.25 0 0 1 0-6.5Z"
          fill="url(#ig-parch)"
          stroke="#2A1A0A"
          stroke-width="0.7"
          stroke-linejoin="round"
        />
        <path
          d="M6 4.5h17a3 3 0 0 1 3 3v14H9a3 3 0 0 0-3 3Z"
          fill="url(#ig-blue)"
          stroke="#2A1A0A"
          stroke-width="0.7"
          stroke-linejoin="round"
        />
        <path d="M10 7.5h12v11H10Z" fill="none" stroke="#E8C26A" stroke-width="1" />
        <circle
          cx="16"
          cy="13"
          r="2.4"
          fill="url(#ig-gold)"
          stroke="#2A1A0A"
          stroke-width="0.7"
          stroke-linejoin="round"
        />
      </g>
      <g v-if="name === 'contests'">
        <path
          d="M8.5 3.5h15v6.5a7.5 7.5 0 0 1-15 0Z"
          fill="url(#ig-gold)"
          stroke="#2A1A0A"
          stroke-width="0.7"
          stroke-linejoin="round"
        />
        <path d="M14.5 17h3v6.5h-3Z" fill="url(#ig-gold)" stroke="#2A1A0A" stroke-width="0.7" stroke-linejoin="round" />
        <path
          d="M10 23.5h12l1.2 4.5H8.8Z"
          fill="url(#ig-gold)"
          stroke="#2A1A0A"
          stroke-width="0.7"
          stroke-linejoin="round"
        />
        <circle
          cx="16"
          cy="9"
          r="2.2"
          fill="url(#ig-red)"
          stroke="#2A1A0A"
          stroke-width="0.7"
          stroke-linejoin="round"
        />
      </g>
      <g v-if="name === 'leaderboard'">
        <path
          d="M4 3.5l4.5 1 15 15-3.5 3.5-15-15Z"
          fill="url(#ig-steel)"
          stroke="#2A1A0A"
          stroke-width="0.7"
          stroke-linejoin="round"
        />
        <path
          d="M28 3.5l-1 4.5-15 15-3.5-3.5 15-15Z"
          fill="url(#ig-steel)"
          stroke="#2A1A0A"
          stroke-width="0.7"
          stroke-linejoin="round"
        />
        <path
          d="M18.5 22.5l4-4 2.2 2.2-4 4Z M9.5 18.5l4 4-2.2 2.2-4-4Z"
          fill="url(#ig-gold)"
          stroke="#2A1A0A"
          stroke-width="0.7"
          stroke-linejoin="round"
        />
        <circle
          cx="25.5"
          cy="25.5"
          r="2.2"
          fill="url(#ig-gold)"
          stroke="#2A1A0A"
          stroke-width="0.7"
          stroke-linejoin="round"
        />
        <circle
          cx="6.5"
          cy="25.5"
          r="2.2"
          fill="url(#ig-gold)"
          stroke="#2A1A0A"
          stroke-width="0.7"
          stroke-linejoin="round"
        />
      </g>
      <g v-if="name === 'notifications'">
        <g transform="translate(6 2.5)">
          <g opacity="0.75">
            <path
              d="M6.3 3.4C6.1 1.6 7.6 1 10 1s3.9 0.6 3.7 2.4L12.1 17c-0.2 1.3-0.9 1.7-2.1 1.7s-1.9-0.4-2.1-1.7Z"
              fill="url(#mk-y)"
            />
            <circle cx="10" cy="23.4" r="3.1" fill="url(#mk-y)" />
          </g>
          <path
            d="M6.3 3.4C6.1 1.6 7.6 1 10 1s3.9 0.6 3.7 2.4L12.1 17c-0.2 1.3-0.9 1.7-2.1 1.7s-1.9-0.4-2.1-1.7Z"
            fill="url(#mk-y)"
          />
          <circle cx="10" cy="23.4" r="3.1" fill="url(#mk-y)" />
        </g>
      </g>
      <g v-if="name === 'profile'">
        <path
          d="M14.6 2.5h2.8v8h-2.8Z"
          fill="url(#ig-red)"
          stroke="#2A1A0A"
          stroke-width="0.7"
          stroke-linejoin="round"
        />
        <path
          d="M6.5 28.5V15.5a9.5 10 0 0 1 19 0v13Z"
          fill="url(#ig-steel)"
          stroke="#2A1A0A"
          stroke-width="0.7"
          stroke-linejoin="round"
        />
        <path d="M8.5 17.5h15v3h-15Z" fill="#0a0a0a" />
        <path
          d="M14.8 20.5h2.4v8h-2.4Z"
          fill="url(#ig-steel)"
          stroke="#2A1A0A"
          stroke-width="0.7"
          stroke-linejoin="round"
        />
        <path
          d="M10 9.5a7 7 0 0 1 4-3"
          stroke="#FFFFFF"
          stroke-width="1.2"
          fill="none"
          opacity="0.6"
          stroke-linecap="round"
        />
      </g>
      <g v-if="name === 'report'">
        <path
          d="M16 2.5l11.5 4v8.5c0 7.2-5.2 12.3-11.5 14.5C9.7 27.3 4.5 22.2 4.5 15V6.5Z"
          fill="url(#ig-gold)"
          stroke="#2A1A0A"
          stroke-width="0.7"
          stroke-linejoin="round"
        />
        <path
          d="M16 5.2l9 3.2v6.8c0 5.7-4 9.8-9 11.6-5-1.8-9-5.9-9-11.6V8.4Z"
          fill="url(#ig-blue)"
          stroke="#2A1A0A"
          stroke-width="0.7"
          stroke-linejoin="round"
        />
        <path
          d="M14.8 8h2.4v16.5h-2.4Z M9.5 13.6h13V16h-13Z"
          fill="url(#ig-gold)"
          stroke="#2A1A0A"
          stroke-width="0.7"
          stroke-linejoin="round"
        />
      </g>
      <g v-if="name === 'settings'">
        <path
          d="M4.5 9h18.5c0 4 2 6 5 6v2.5H20l-1 4h4v4.5H9V21h4l-1-4H8.3C5 17 4.5 12.5 4.5 9Z"
          fill="url(#ig-steel)"
          stroke="#2A1A0A"
          stroke-width="0.7"
          stroke-linejoin="round"
        />
        <path d="M7 10.5h14" stroke="#FFFFFF" stroke-width="1.1" opacity="0.6" stroke-linecap="round" />
      </g>
      <g v-if="name === 'bug-report'">
        <g>
          <path
            d="M14 2.5h4v5h-4Z M14 24.5h4v5h-4Z M2.5 14h5v4h-5Z M24.5 14h5v4h-5Z"
            fill="url(#ig-gold)"
            stroke="#2A1A0A"
            stroke-width="0.7"
            stroke-linejoin="round"
          />
          <path
            d="M14 2.5h4v5h-4Z M14 24.5h4v5h-4Z M2.5 14h5v4h-5Z M24.5 14h5v4h-5Z"
            fill="url(#ig-gold)"
            stroke="#2A1A0A"
            stroke-width="0.7"
            stroke-linejoin="round"
            transform="rotate(45 16 16)"
          />
          <circle
            cx="16"
            cy="16"
            r="9"
            fill="url(#ig-gold)"
            stroke="#2A1A0A"
            stroke-width="0.7"
            stroke-linejoin="round"
          />
          <circle cx="16" cy="16" r="3.6" fill="#0a0a0a" stroke="#2A1A0A" stroke-width="0.7" stroke-linejoin="round" />
        </g>
      </g>
      <g v-if="name === 'search'">
        <path
          d="M9.5 28.5h13l-2.2-4.5h-8.6Z"
          fill="url(#ig-wood)"
          stroke="#2A1A0A"
          stroke-width="0.7"
          stroke-linejoin="round"
        />
        <circle
          cx="16"
          cy="14"
          r="10"
          fill="url(#ig-purple)"
          stroke="#2A1A0A"
          stroke-width="0.7"
          stroke-linejoin="round"
        />
        <ellipse cx="12.5" cy="10" rx="3.2" ry="2" fill="#FFFFFF" opacity="0.55" transform="rotate(-30 12.5 10)" />
      </g>
      <g v-if="name === 'game-version'">
        <circle
          cx="16"
          cy="16"
          r="13"
          fill="url(#ig-gold)"
          stroke="#2A1A0A"
          stroke-width="0.7"
          stroke-linejoin="round"
        />
        <circle
          cx="16"
          cy="16"
          r="10.3"
          fill="url(#ig-blue)"
          stroke="#2A1A0A"
          stroke-width="0.7"
          stroke-linejoin="round"
        />
        <path
          d="M26.60 16.00 L28.40 16.00 M25.18 21.30 L26.74 22.20 M21.30 25.18 L22.20 26.74 M16.00 26.60 L16.00 28.40 M10.70 25.18 L9.80 26.74 M6.82 21.30 L5.26 22.20 M5.40 16.00 L3.60 16.00 M6.82 10.70 L5.26 9.80 M10.70 6.82 L9.80 5.26 M16.00 5.40 L16.00 3.60 M21.30 6.82 L22.20 5.26 M25.18 10.70 L26.74 9.80"
          stroke="#2A1A0A"
          stroke-width="0.9"
        />
        <ellipse
          cx="16"
          cy="16"
          rx="10.3"
          ry="4"
          fill="none"
          stroke="#E8C26A"
          stroke-width="0.9"
          transform="rotate(-25 16 16)"
        />
        <path d="M16 16 L16 7.5" stroke="#F2C76A" stroke-width="2" stroke-linecap="round" />
        <path d="M16 16 L22 19.5" stroke="#D8DDE6" stroke-width="1.6" stroke-linecap="round" />
        <circle
          cx="16"
          cy="16"
          r="2.2"
          fill="url(#ig-gold)"
          stroke="#2A1A0A"
          stroke-width="0.7"
          stroke-linejoin="round"
        />
        <circle cx="11" cy="11.5" r="0.9" fill="#FFFFFF" />
        <circle cx="21.5" cy="12" r="0.7" fill="#FFFFFF" />
      </g>
    </svg>
  </span>
</template>

<style scoped>
/* Frame of the kit: a bevelled metal ring around a dark, radial-lit window */
.frame {
  position: relative;
  display: inline-block;
  width: 68px;
  height: 68px;
  box-sizing: border-box;
  padding: var(--kit-frame-width);
  border-radius: var(--radius-md);
  background: linear-gradient(
    145deg,
    var(--kit-frame-hi) 0%,
    var(--kit-frame-mid) 35%,
    var(--kit-frame-low) 70%,
    var(--kit-frame-edge) 100%
  );
  box-shadow: var(--kit-frame-shadow);
}

/* Header size: the same frame, 30 px and a thinner ring (the header mockup) */
.frame.sm {
  width: var(--kit-icon-sm);
  height: var(--kit-icon-sm);
  padding: var(--kit-frame-width-sm);
  border-radius: var(--radius-sm);
}

.art {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  filter: drop-shadow(0 0 1.2px var(--kit-glow-soft)) drop-shadow(0 0 4px var(--kit-glow-warm));
}
</style>
