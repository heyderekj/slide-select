/**
 * The component's own styles. Sizes come from Koati: 14px words, 18px between the drum's rows,
 * peeks at 12px, every move 180ms or less. Everything a page may want to change is a custom
 * property (`--slide-select-*`) or a part (`::part(word)`); see the README.
 */
export const styles = /* css */ `
:host {
  --_ink: var(--slide-select-ink, light-dark(#1d1b18, #f2efea));
  --_muted: var(--slide-select-muted, light-dark(#6c6760, #a39d95));
  --_surface: var(--slide-select-surface, light-dark(#f3f2f0, #252320));
  --_raised: var(--slide-select-raised, light-dark(#ffffff, #33302c));
  --_border: var(--slide-select-border, light-dark(rgb(0 0 0 / 0.09), rgb(255 255 255 / 0.1)));
  --_shadow: var(--slide-select-shadow, 0 1px 2px rgb(0 0 0 / 0.06));
  --_accent: var(--slide-select-accent, var(--_ink));
  --_on-accent: var(--slide-select-on-accent, var(--_raised));
  --_radius: var(--slide-select-radius, 12px);
  --_chip-radius: var(--slide-select-chip-radius, 6px);
  --_ease: var(--slide-select-ease, cubic-bezier(0.25, 1, 0.5, 1));
  --_duration: var(--slide-select-duration, 180ms);
  --_focus: var(--slide-select-focus-ring, var(--_accent));

  display: inline-flex;
  vertical-align: middle;
  max-width: 100%;
  font-size: 14px;
  color: var(--_ink);
}
:host([hidden]) { display: none; }
:host([disabled]) { opacity: 0.5; pointer-events: none; }
* { box-sizing: border-box; }

.base {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 2.2857em;
  min-width: 0;
  padding: 0 0.7143em;
  border-radius: var(--_radius);
  background: var(--_surface);
  box-shadow: 0 0 0 1px var(--_border), var(--_shadow);
  font-weight: 500;
  line-height: 1;
  white-space: nowrap;
  -webkit-tap-highlight-color: transparent;
}
/* Open, the end keeps room for the last word's chip and where-you-are */
.base[data-open] { padding-right: 1.2857em; }

.lead { display: inline-flex; align-items: center; gap: 6px; font-weight: 650; }
.lead:not(.has-lead) { display: none; }
.rule { width: 1px; height: 1.1429em; margin: 0 4px 0 2px; background: color-mix(in srgb, var(--_ink) 15%, transparent); flex: none; }
.sep { margin: 0 1px; color: color-mix(in srgb, var(--_muted) 70%, transparent); }
.sep.is-hidden, .rule.is-hidden { display: none; }

.word { position: relative; display: inline-flex; align-items: center; border-radius: var(--_chip-radius); color: var(--_muted); cursor: ns-resize; touch-action: none; user-select: none; -webkit-user-select: none; outline: none; }
.word.is-set { color: var(--_ink); font-weight: 600; }
.word:focus-visible { outline: 2px solid var(--_focus); outline-offset: 3px; border-radius: calc(var(--_chip-radius) + 1px); }
/* Each word answers the pointer out to the middle of the gap, and over its peeks while they show */
.word::before { content: ''; position: absolute; inset: 0 -0.643em; }
.word.is-peeking::before { top: 0; bottom: -1em; }
.word.is-peeking.is-tall::before { top: -1em; }
.word.is-hot { z-index: 10; }
/* Hidden, a word at its usual is still there for Tab and a screen reader */
.word.is-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }

/*
 * The slot clips its drum once the word has rested a beat, so the choices waiting above and below
 * never add to a scroll box around the component. They only spill out while the word peeks.
 */
.slot { position: relative; display: inline-block; height: 1.5714em; margin: 0 -0.4286em; }
.slot.is-clipped { overflow: clip; }
.inner { position: relative; display: inline-block; width: max-content; min-width: 100%; height: 100%; padding: 0 0.4286em; pointer-events: none; }
.chip { position: absolute; inset-block: 0; left: 0; right: 0; border-radius: var(--_chip-radius); background: var(--_raised); box-shadow: 0 0 0 1px var(--_border), 0 2px 6px -2px rgb(0 0 0 / 0.18); opacity: 0; transition: opacity 150ms; }
.chip.has-roll { right: -0.5em; }
.word.is-hot .chip { opacity: 1; }
.sizer { display: inline-block; visibility: hidden; line-height: 1.5714em; }
.base.is-growing { clip-path: inset(-48px 0 -48px -48px); }
.base.is-growing > * { flex-shrink: 0; }
.sizer.is-holding { display: inline-grid; }
.sizer.is-holding > span { grid-area: 1 / 1; }

.choice {
  position: absolute; top: 50%; left: 0.4286em;
  display: inline-flex; align-items: center;
  transform-origin: left center;
  line-height: 1;
  pointer-events: none;
  transition: transform var(--_duration) var(--_ease), opacity var(--_duration) var(--_ease), color var(--_duration) var(--_ease);
}
.choice.is-peek { color: var(--_muted); font-weight: 500; }
.choice.is-peek.is-seen { pointer-events: auto; }
.choice.is-usual { text-decoration: underline dotted color-mix(in srgb, var(--_muted) 60%, transparent); text-underline-offset: 4px; }
.chev { width: 0.8571em; height: 0.8571em; margin-left: 0.2em; fill: none; stroke: currentColor; stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; }

/* Where you are: a dot each for a few, a track for many */
.where { position: absolute; top: 50%; right: -2px; translate: 0 -50%; opacity: 0; transition: opacity 150ms; }
.word.is-hot .where { opacity: 1; }
.dots { display: flex; flex-direction: column; gap: 2px; }
.dots i { display: block; width: 3px; height: 3px; border-radius: 999px; background: color-mix(in srgb, var(--_ink) 25%, transparent); }
.dots i.on { background: var(--_accent); }
.track { position: relative; display: block; width: 3px; height: 14px; border-radius: 999px; background: color-mix(in srgb, var(--_ink) 20%, transparent); }
.track b { position: absolute; inset-inline: 0; display: block; border-radius: 999px; background: var(--_accent); transition: top var(--_duration) var(--_ease); }

/* Popovers: the list a press on the view word opens, and a finger's fan */
.pop {
  position: fixed; inset: auto; margin: 0; border: 0;
  z-index: 60;
  padding: 4px;
  overflow: auto;
  max-height: min(60vh, 420px);
  border-radius: 14px;
  background: var(--_raised);
  color: var(--_ink);
  font-size: 14px;
  font-family: inherit;
  box-shadow: 0 24px 48px -16px rgb(0 0 0 / 0.45), 0 0 0 1px var(--_border);
  outline: none;
  transform-origin: top left;
  animation: pop 150ms var(--_ease) both;
}
.fan { border-radius: 16px; padding: 4px; overflow: hidden; max-height: none; }
.listrow { display: flex; align-items: center; gap: 8px; padding: 7px 10px 7px 8px; border-radius: 9px; cursor: pointer; white-space: nowrap; color: color-mix(in srgb, var(--_ink) 75%, transparent); }
.listrow.is-on { color: var(--_ink); font-weight: 600; }
.listrow.is-at { background: color-mix(in srgb, var(--_ink) 7%, transparent); }
.tick { width: 12px; height: 12px; flex: none; fill: none; stroke: var(--_accent); stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; visibility: hidden; }
.listrow.is-on .tick { visibility: visible; }
.listlabel { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.listrow.is-sortable { position: relative; min-height: 34px; padding-block: 4px; padding-inline-end: 4px; user-select: none; -webkit-user-select: none; touch-action: pan-y; }
.listrow.is-dragging { z-index: 1; background: var(--_raised); color: var(--_ink); box-shadow: 0 8px 20px -8px rgb(0 0 0 / 0.4), 0 0 0 1px var(--_border); cursor: grabbing; }
.list.is-sorting { cursor: grabbing; }
.list.is-sorting .listrow:not(.is-dragging) { transition: none; }
.pin { display: grid; place-items: center; width: 26px; height: 26px; flex: none; margin: 0; padding: 0; border: 0; border-radius: 7px; background: none; color: color-mix(in srgb, var(--_ink) 55%, transparent); cursor: pointer; opacity: 0; transition: opacity 100ms; }
.pin:hover { color: var(--_ink); background: color-mix(in srgb, var(--_ink) 7%, transparent); }
.listrow.is-at .pin, .pin.is-pinned { opacity: 1; }
.pin.is-pinned { color: var(--_accent); }
.pinmark { width: 14px; height: 14px; fill: none; stroke: currentColor; stroke-width: 1.4; stroke-linecap: round; stroke-linejoin: round; }
.pin.is-pinned .pinmark { fill: currentColor; }
@media (pointer: coarse) { .pin { opacity: 1; } }
.listline { height: 1px; margin: 4px 10px; background: var(--_border); }
.listhint { margin: 4px 0 0; padding: 8px 10px 4px; border-top: 1px solid var(--_border); font-size: 12px; white-space: nowrap; color: color-mix(in srgb, var(--_ink) 55%, transparent); }
.fanrow { display: flex; align-items: center; padding: 0 12px; border-radius: 12px; font-size: 15px; font-weight: 500; color: color-mix(in srgb, var(--_ink) 70%, transparent); white-space: nowrap; transition: background 100ms, color 100ms; }
.fanrow.is-on { font-weight: 650; color: var(--_ink); }
.fanrow.is-at { background: var(--_accent); color: var(--_on-accent); }
@keyframes pop { from { opacity: 0; transform: translateY(-4px) scale(0.96); } }

@media (prefers-reduced-motion: reduce) {
  .choice { transition: opacity var(--_duration); }
  .pop { animation: none; }
}
`;
