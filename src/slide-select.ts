/**
 * <slide-select>: a sentence of words, each a drum of choices you roll in place.
 *
 * Ported from Koati's `shell/mode-words.tsx` ("Slide select, calmer", Dec 2026) by way of the
 * framework-free copy on heyderekj.com/slideselect.
 *
 * - Hover a word and its neighbors peek after 150ms.
 * - A wheel notch or trackpad swipe that starts on a word rolls it one step: the word leans toward the
 *   next choice as the swipe builds, steps at 36px, and holds for the rest of that swipe. A swipe that was
 *   already scrolling the page stays the page's until it rests. The component never scrolls anything.
 * - Press to step on, or press a peek to roll to it. A press (or Enter) on a view word opens every choice
 *   in a list instead. Drag up or down to scrub (8px of give, then 28px a step).
 * - A finger presses a word and its choices drop under it: slide to one and let go. A quick tap steps.
 * - ↑ ↓ roll, ← → move between words, Enter steps (or opens the view's list), Home resets,
 *   Esc cancels or closes, type to jump (5+ choices).
 * - A word at its usual hides until the sentence is pointed at or focused.
 *
 * `input` fires each time a word moves; `change` fires once its choice settles, 250ms after the last move.
 */
import { styles } from './styles.js';

export type Choice = { value: string; label: string };
export type How = 'wheel' | 'press' | 'peek' | 'drag' | 'key' | 'type' | 'touch' | 'list' | 'reset' | 'api';

/** `event.detail` of `input` and `change`. */
export interface SlideSelectDetail {
  /** The word that moved: its `name`. */
  name: string;
  value: string;
  label: string;
  /** What moved it. */
  how: How;
}
/** `event.detail` of `order`: someone dragged or pinned a choice in a view word's list. */
export interface SlideSelectOrderDetail {
  name: string;
  /** Every choice's value, in the new order, pins first. */
  order: string[];
  /** The values pinned above the line. */
  pins: string[];
}
/** `event.detail` of `peek`: a pointer resting on a word opened its peeks. */
export interface SlideSelectPeekDetail {
  name: string;
  value: string;
}

type Spec = {
  key: string;
  label: string;
  options: Choice[];
  value: string;
  usual: string;
  view: boolean;
  always: boolean;
  /**
   * Where this view word keeps its visitor's own order and pins (localStorage), from `data-order`.
   * Null: the list keeps the markup's order and can't be pinned.
   */
  order: string | null;
  /** The <select> it was read from, kept in step so a form submits it. */
  source: HTMLSelectElement | null;
};

const SETTLE = 250;
const PEEK_DELAY = 150;
/* One swipe, one step (Koati, 2026-12-04, "Slide select, calmer" 1A). */
const SWIPE_DISTANCE = 36;
const SWIPE_PAUSE = 150;
/** How far the word leans toward its next choice before it steps, in px. */
const LEAN = 5;
/** A swipe that started on the page stays the page's until it rests this long. */
const PAGE_SWIPE_REST = 200;
const TYPEAHEAD_PAUSE = 650;
const TYPEAHEAD_MIN = 5;
const GIVE = 8;
const STEP_PX = 28;
/** How far apart the drum's rows sit: 18px at 14px type. */
const ROW = 18 / 14;
/** A peek is the word at 12px beside its 14px self. */
const PEEK = 12 / 14;

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const mod = (a: number, n: number) => ((a % n) + n) % n;
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const CHEV_UP = '<svg class="chev" part="chevron" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 7.5 6 4.5l3 3"/></svg>';
const CHEV_DOWN = '<svg class="chev" part="chevron" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.5 6 7.5l3-3"/></svg>';
const PIN = '<svg class="pinmark" viewBox="0 0 16 16" aria-hidden="true"><path d="M5.5 2h5l-.6 4.2L12 8.4v1.1H4V8.4l2.1-2.2zM8 9.5V14"/></svg>';
const STORE = 'slide-select:order:';
/** A row's drag waits for this much movement from a mouse, or this long held still from a finger. */
const DRAG_GIVE = 4;
const DRAG_HOLD = 260;
const TICK = '<svg class="tick" part="check" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 6.4 5 8.8l4.5-5.6"/></svg>';
const canPopover = typeof HTMLElement !== 'undefined' && 'popover' in HTMLElement.prototype;
let uid = 0;

type Word = Spec & {
  /** The choices in the markup's order; `options` is them in the visitor's order. */
  base: Choice[];
  /** The visitor's order and pins, as kept. */
  kept: string[];
  pins: string[];
  /** What it says while rolling, before the choice settles. */
  shown: string | null;
  /** Where the wheel has turned to. It counts past the last choice rather than wrapping. */
  turn: number;
  lockedWidth?: number;
  measured: number;
  commit?: number;
  el: HTMLElement;
  sep: HTMLElement;
  slot: HTMLElement;
  sizer: HTMLElement;
  chip: HTMLElement;
  where: HTMLElement;
  rows: Map<number, HTMLElement>;
  clip?: number;
};

type Wheel = { key: string; at: number; direction: number; magnitude: number; distance: number; stepped: boolean; steppedAt: number };

type Core = {
  destroy: () => void;
  value: (key: string) => string | undefined;
  set: (key: string, value: string, how?: How) => void;
  reset: () => void;
  hold: (key: string | null) => void;
  choices: (key: string, options: Choice[], value: string, usual: string) => void;
  isOpen: () => boolean;
  keys: () => string[];
};

type Hooks = {
  input: (w: Spec, how: How) => void;
  change: (w: Spec, how: How) => void;
  peek: (w: Spec) => void;
  order: (w: Spec, pins: string[]) => void;
  toggle: (open: boolean) => void;
  showAll: () => boolean;
  disabled: () => boolean;
};

/* ---------- A view word's own order (Koati, 2026-12-04, 3F) ---------- */

function load(key: string): { order: string[]; pins: string[] } | null {
  try {
    const v = JSON.parse(localStorage.getItem(STORE + key) ?? 'null');
    if (v && Array.isArray(v.order) && Array.isArray(v.pins)) return { order: v.order.map(String), pins: v.pins.map(String) };
  } catch { /* storage blocked or garbled */ }
  return null;
}
function save(key: string, order: string[], pins: string[]) {
  try { localStorage.setItem(STORE + key, JSON.stringify({ order, pins })); } catch { /* storage blocked */ }
}
/** The choices in the visitor's order, pins first; choices the order doesn't know keep the markup's place at the end. */
function arrange(w: Word) {
  if (!w.order) { w.options = w.base; return; }
  const values = w.base.map((o) => o.value);
  const known = w.kept.filter((v, i) => values.includes(v) && w.kept.indexOf(v) === i);
  const all = [...known, ...values.filter((v) => !known.includes(v))];
  const pins = w.pins.filter((v) => values.includes(v));
  w.pins = pins;
  const seq = [...all.filter((v) => pins.includes(v)), ...all.filter((v) => !pins.includes(v))];
  w.options = seq.map((v) => w.base.find((o) => o.value === v)!);
}

function mount(root: ShadowRoot, host: HTMLElement, specs: Spec[], label: string, hooks: Hooks): Core {
  const off = new AbortController();
  const signal = off.signal;
  const timers = new Set<number>();
  const later = (fn: () => void, ms: number) => {
    const t = window.setTimeout(() => { timers.delete(t); fn(); }, ms);
    timers.add(t);
    return t;
  };
  const stop = (t: number | undefined) => { if (t !== undefined) { clearTimeout(t); timers.delete(t); } };

  const pill = document.createElement('div');
  pill.className = 'base';
  pill.setAttribute('part', 'base');
  pill.setAttribute('role', 'group');
  pill.setAttribute('aria-label', label);

  const lead = document.createElement('span');
  lead.className = 'lead';
  lead.setAttribute('part', 'lead');
  lead.innerHTML = '<slot name="lead"></slot>';
  const leadSlot = lead.querySelector('slot')!;
  pill.append(lead);
  const rule = document.createElement('span');
  rule.className = 'rule';
  rule.setAttribute('part', 'rule');
  rule.setAttribute('aria-hidden', 'true');
  pill.append(rule);
  /** The lead has a name of its own (text, not just an icon), so a hairline sits between it and the first word. */
  const readLead = () => {
    const nodes = leadSlot.assignedNodes({ flatten: true });
    lead.classList.toggle('has-lead', nodes.length > 0);
    const named = nodes.some((n) => (n.textContent ?? '').trim() !== '');
    rule.hidden = !named;
  };
  leadSlot.addEventListener('slotchange', () => { readLead(); draw(); }, { signal });

  const words: Word[] = specs.map((spec, i) => {
    const sep = document.createElement('span');
    sep.setAttribute('aria-hidden', 'true');
    sep.className = 'sep';
    sep.setAttribute('part', 'separator');
    sep.textContent = '·';
    const el = document.createElement('span');
    el.className = 'word';
    el.dataset.word = spec.key;
    el.setAttribute('role', 'spinbutton');
    el.tabIndex = 0;
    el.setAttribute('aria-label', spec.label);
    el.setAttribute('aria-valuemin', '1');
    el.setAttribute('aria-valuemax', String(spec.options.length));
    if (spec.options.length > 1) el.setAttribute('aria-keyshortcuts', 'ArrowUp ArrowDown Home');
    el.innerHTML = `<span class="slot is-clipped"><span class="inner"><span class="chip" part="chip" aria-hidden="true"></span><span class="sizer" aria-hidden="true"></span><span class="where" part="position" aria-hidden="true"></span></span></span>`;
    if (i > 0) pill.append(sep);
    pill.append(el);
    const w: Word = {
      ...spec,
      base: spec.options,
      kept: [],
      pins: [],
      shown: null,
      turn: Math.max(0, spec.options.findIndex((o) => o.value === spec.value)),
      measured: 0,
      el,
      sep,
      slot: el.querySelector('.slot')!,
      sizer: el.querySelector('.sizer')!,
      chip: el.querySelector('.chip')!,
      where: el.querySelector('.where')!,
      rows: new Map(),
    };
    if (spec.options.length > 1) w.chip.classList.add('has-roll');
    return w;
  });
  root.append(pill);
  readLead();
  words.forEach((w) => {
    if (!w.order) return;
    const k = load(w.order);
    if (!k) return;
    w.kept = k.order;
    w.pins = k.pins;
    arrange(w);
    w.turn = Math.max(0, w.options.findIndex((o) => o.value === w.value));
  });

  const get = (key: string | null | undefined) => words.find((w) => w.key === key);
  const current = (w: Word) => w.shown ?? w.value;
  const indexOf = (w: Word, v = current(w)) => Math.max(0, w.options.findIndex((o) => o.value === v));
  const labelOf = (w: Word, v = current(w)) => w.options.find((o) => o.value === v)?.label ?? v;
  const asSpec = (w: Word): Spec => ({ ...w, value: current(w) });

  // Which word peeks: from the pointer after 150ms, a press, or focus. They never fight.
  let hover: { open: boolean; key: string | null } = { open: false, key: null };
  let focusKey: string | null = null;
  let held: string | null = null;
  let hoverTimer: number | undefined;
  let pointed: string | null = null;
  let roll: { key: string; dir: number } | null = null;
  let drag: { key: string; y: number; applied: number; moved: boolean; id: number } | null = null;
  let press: { key: string; y: number; id: number; timer: number } | null = null;
  let fan: { key: string; at: number; top: number; row: number; el: HTMLElement } | null = null;
  let typed: { key: string; text: string; at: number } | null = null;
  let wheel: Wheel | null = null;
  /** The list a press on the view word opened. Its word shows no peeks while it's open. */
  let listed: {
    key: string;
    el: HTMLElement;
    at: number;
    anchor: HTMLElement;
    keyboard: boolean;
    /** A row in hand: `on` once it moves (a mouse) or holds still long enough (a finger). */
    drag: { value: string; id: number; y0: number; y: number; grab: number; top: number; row: number; on: boolean; order: string[]; timer: number | undefined } | null;
    /** A drag just ended, so the click that follows isn't a pick. */
    dragged: boolean;
  } | null = null;
  let wasOpen = false;
  let pillWidth = 0;
  /** The widest the open sentence has been: open, it only grows, so nothing slides under the pointer. */
  let widest = 0;
  /** The word the wheel last rolled keeps the wheel until the pointer moves to another word. */
  let stick: string | null = null;

  const isOpen = () => hover.open || focusKey !== null || held !== null;
  const hot = () => {
    const k = held ?? (isOpen() ? (hover.key ?? focusKey) : null);
    return k !== null && k === listed?.key ? null : k;
  };
  const parts = (el: HTMLElement, base: string, on: Record<string, boolean>) =>
    el.setAttribute('part', [base, ...Object.keys(on).filter((k) => on[k])].join(' '));

  /* ---------- Drawing ---------- */

  function drawWord(w: Word, row: number) {
    const open = isOpen();
    const n = w.options.length;
    const v = current(w);
    const i = indexOf(w, v);
    const text = labelOf(w, v);
    const usual = v === w.usual;
    const isHot = hot() === w.key;
    const hidden = !open && !hooks.showAll() && !w.view && !w.always && usual;

    // Turn the wheel the way the roll went, so last → first still turns forward.
    const at = mod(w.turn, n);
    if (n > 0 && at !== i) {
      const ahead = mod(i - at, n);
      const dir = roll?.key === w.key ? roll.dir : ahead <= n / 2 ? 1 : -1;
      w.turn += dir > 0 ? ahead : ahead - n;
    }

    const set = w.view || w.always || !usual;
    w.el.classList.toggle('is-hidden', hidden);
    w.sep.classList.toggle('is-hidden', hidden);
    w.el.classList.toggle('is-hot', isHot);
    w.el.classList.toggle('is-set', set);
    w.el.classList.toggle('is-view', w.view);
    w.el.classList.toggle('is-pending', w.shown !== null);
    w.el.classList.toggle('is-peeking', isHot && n > 1);
    w.el.classList.toggle('is-tall', isHot && n > 2);
    parts(w.el, 'word', { hot: isHot, set, view: w.view, pending: w.shown !== null });
    w.el.setAttribute('aria-valuenow', String(i + 1));
    w.el.setAttribute('aria-valuetext', text);
    // A view holds the room of its widest choice while the sentence is open, so rolling it never
    // moves the words after it under the pointer. It fits its choice again once the sentence closes.
    const holdRoom = open && w.view && n > 1;
    w.sizer.classList.toggle('is-holding', holdRoom);
    if (holdRoom) w.sizer.innerHTML = w.options.map((o) => `<span>${esc(o.label)}</span>`).join('');
    else w.sizer.textContent = text;
    // Unclip the drum the moment the word peeks; clip it again once its peeks have faded.
    stop(w.clip);
    if (isHot) w.slot.classList.remove('is-clipped');
    else if (!w.slot.classList.contains('is-clipped')) w.clip = later(() => w.slot.classList.add('is-clipped'), 200);

    const showUp = isHot && n > 2;
    const showDown = isHot && n > 1;
    const keep = new Set<number>();
    for (let k = w.turn - 2; k <= w.turn + 2; k++) {
      keep.add(k);
      const off = k - w.turn;
      const o = w.options[mod(k, n)];
      const seen = off === 0 || (off === -1 && showUp) || (off === 1 && showDown);
      let el = w.rows.get(k);
      const fresh = !el;
      if (!el) {
        el = document.createElement('span');
        w.rows.set(k, el);
      }
      const r = el;
      const isUsual = off === 0 && !isHot && usual && !w.always && !w.view;
      r.className = 'choice';
      r.classList.toggle('is-peek', off !== 0);
      r.classList.toggle('is-seen', seen);
      r.classList.toggle('is-usual', isUsual);
      parts(r, 'choice', { current: off === 0, peek: off !== 0 && seen, usual: isUsual });
      if (off === 0) r.removeAttribute('aria-hidden');
      else r.setAttribute('aria-hidden', 'true');
      r.innerHTML = off === 0 ? esc(text) : esc(o.label) + (off === -1 ? CHEV_UP : off === 1 ? CHEV_DOWN : '');
      // `--lean`: a swipe building toward the next choice tips the drum that way before it steps.
      r.style.transform = `translateY(calc(-50% + ${off * row + (off === 0 ? 0 : Math.sign(off) * 0.5)}px - var(--lean, 0px))) scale(${off === 0 ? 1 : PEEK})`;
      r.style.opacity = seen ? '1' : '0';
      if (fresh) w.where.before(r);
    }
    for (const [k, r] of w.rows) if (!keep.has(k)) { r.remove(); w.rows.delete(k); }

    // Where you are in the roll: a dot each for a few, a track for many.
    if (n <= 5) {
      w.where.innerHTML = `<span class="dots">${w.options.map((_, k) => `<i part="dot${k === i ? ' current' : ''}"${k === i ? ' class="on"' : ''}></i>`).join('')}</span>`;
    } else {
      const seg = Math.max(5, 14 / n);
      w.where.innerHTML = `<span class="track" part="track"><b part="thumb" style="top:${((14 - seg) * i) / (n - 1)}px;height:${seg}px"></b></span>`;
    }

    // Keep the hit area steady while rolling, then ease the slot to the settled width.
    w.slot.getAnimations().forEach((a) => a.cancel());
    w.slot.style.width = w.lockedWidth !== undefined && !holdRoom ? `${w.lockedWidth}px` : '';
    const was = w.measured;
    const now = w.slot.getBoundingClientRect().width;
    w.measured = hidden ? 0 : now;
    if ((w.lockedWidth === undefined || holdRoom) && was && !hidden && Math.abs(was - now) > 0.5 && !reduced()) {
      w.slot.animate([{ width: `${was}px` }, { width: `${now}px` }], { duration: 180, easing: 'cubic-bezier(.25,1,.5,1)' });
    }
  }

  function draw() {
    const open = isOpen();
    pill.toggleAttribute('data-open', open);
    parts(pill, 'base', { open });
    const row = parseFloat(getComputedStyle(pill).fontSize) * ROW;
    words.forEach((w) => drawWord(w, row));
    pill.style.minWidth = '';
    if (open) {
      widest = Math.max(widest, pill.getBoundingClientRect().width);
      pill.style.minWidth = `${widest}px`;
    } else {
      widest = 0;
      stick = null;
    }
    // The pill grows and shrinks to what it says when it opens and closes, rather than jumping.
    const now = pill.getBoundingClientRect().width;
    if (open !== wasOpen && pillWidth && Math.abs(pillWidth - now) > 1 && !reduced()) {
      // Growing, the words keep their full width and the edge uncovers them, so none squeezes and springs back.
      const growing = now > pillWidth;
      pill.classList.toggle('is-growing', growing);
      const grow = pill.animate([{ width: `${pillWidth}px` }, { width: `${now}px` }], { duration: 180, easing: 'cubic-bezier(.25,1,.5,1)' });
      const done = () => pill.classList.remove('is-growing');
      grow.finished.then(done, done);
    }
    const toggled = open !== wasOpen;
    wasOpen = open;
    pillWidth = now;
    if (toggled) hooks.toggle(open);
  }

  /* ---------- Choosing ---------- */

  function commit(w: Word, how: How) {
    stop(w.commit);
    w.commit = undefined;
    if (w.shown === null) return;
    const v = w.shown;
    w.shown = null;
    w.lockedWidth = undefined;
    const changed = v !== w.value;
    w.value = v;
    draw();
    if (changed) hooks.change(asSpec(w), how);
  }

  function change(w: Word, next: string, dir: number, how: How, immediate = false) {
    roll = { key: w.key, dir };
    if (w.lockedWidth === undefined) w.lockedWidth = w.slot.getBoundingClientRect().width;
    const moved = next !== current(w);
    w.shown = next;
    draw();
    if (moved) hooks.input(asSpec(w), how);
    stop(w.commit);
    if (immediate) commit(w, how);
    else if (!(drag?.key === w.key && drag.moved)) w.commit = later(() => commit(w, how), SETTLE);
  }

  function step(key: string, dir: number, how: How, immediate = false) {
    const w = get(key);
    if (!w || w.options.length < 2) return;
    const n = w.options.length;
    change(w, w.options[mod(indexOf(w) + dir, n)].value, dir, how, immediate);
  }

  function toUsual(key: string) {
    const w = get(key);
    if (!w || current(w) === w.usual) return false;
    change(w, w.usual, -1, 'key');
    return true;
  }

  function cancel(key: string | null) {
    const w = get(key);
    if (!w || w.shown === null) return false;
    stop(w.commit);
    if (drag?.key === w.key) drag = null;
    typed = null;
    roll = null;
    const was = current(w);
    w.shown = null;
    w.lockedWidth = undefined;
    draw();
    // The word went back to where it was: say so, so anything that followed the roll follows it back.
    if (was !== w.value) hooks.input(asSpec(w), 'key');
    return true;
  }

  function typeToJump(key: string, letter: string) {
    const w = get(key);
    if (!w || w.options.length < TYPEAHEAD_MIN) return false;
    const ch = letter.toLocaleLowerCase();
    const t = performance.now();
    const prefix = typed?.key === key && t - typed.at < TYPEAHEAD_PAUSE ? typed.text : '';
    const i = indexOf(w);
    const ordered = [...w.options.slice(i + 1), ...w.options.slice(0, i + 1)];
    const match = (o: Choice, q: string) => o.label.trimStart().toLocaleLowerCase().startsWith(q);
    let text = prefix === ch ? ch : prefix + ch;
    let option = text.length > 1 ? w.options.find((o) => match(o, text)) : undefined;
    if (!option) {
      text = ch;
      option = ordered.find((o) => match(o, text));
    }
    typed = { key, text, at: t };
    if (option && option.value !== current(w)) {
      const distance = mod(w.options.indexOf(option) - i, w.options.length);
      change(w, option.value, distance <= w.options.length / 2 ? 1 : -1, 'type');
    }
    return true;
  }

  function close() {
    stop(hoverTimer);
    typed = null;
    hover = { open: false, key: null };
    focusKey = null;
    draw();
  }

  /* ---------- Popovers: the view's list and a finger's fan ---------- */

  /** Shown in the top layer where the browser has one, so no transform or clipping box can catch it. */
  function popOut(el: HTMLElement) {
    if (canPopover) el.popover = 'manual';
    root.append(el);
    if (canPopover) {
      try { el.showPopover(); } catch { /* already showing */ }
    }
  }
  function placeUnder(el: HTMLElement, box: DOMRect, width: number, gap: number) {
    el.style.width = `${width}px`;
    el.style.left = `${Math.max(8, Math.min(box.left - 4, innerWidth - width - 8))}px`;
    el.style.top = `${box.bottom + gap}px`;
  }

  function fanOut(key: string) {
    const w = get(key);
    if (!w || w.options.length < 2) return;
    const box = w.el.getBoundingClientRect();
    // Rows a thumb can land on, shorter only when a long list would run off the screen.
    const row = Math.max(30, Math.min(44, (innerHeight - box.bottom - 96) / w.options.length));
    const el = document.createElement('div');
    el.className = 'pop fan';
    el.setAttribute('part', 'fan');
    el.setAttribute('aria-hidden', 'true');
    placeUnder(el, box, 220, 8);
    fan = { key, at: indexOf(w), top: box.bottom + 8, row, el };
    drawFan();
    popOut(el);
    navigator.vibrate?.(4);
  }
  function drawFan() {
    if (!fan) return;
    const f = fan;
    const w = get(f.key)!;
    const on = indexOf(w);
    f.el.innerHTML = w.options
      .map((o, j) => {
        const p = ['fan-option', j === f.at ? 'active' : '', j === on ? 'selected' : ''].filter(Boolean).join(' ');
        return `<div class="fanrow${j === f.at ? ' is-at' : ''}${j === on ? ' is-on' : ''}" part="${p}" style="height:${f.row}px">${esc(o.label)}</div>`;
      })
      .join('');
  }
  function letGo() {
    if (press) stop(press.timer);
    press = null;
    fan?.el.remove();
    fan = null;
  }

  const lists = (w: Word | undefined): w is Word => !!w && w.view && w.options.length > 2;
  /** The list's rows, in the order they show: while a row is dragged, where it would land. */
  const rowsOf = (l: NonNullable<typeof listed>, w: Word) => l.drag?.order.map((v) => w.options.find((o) => o.value === v)!) ?? w.options;
  function drawList() {
    if (!listed) return;
    const l = listed;
    const w = get(l.key)!;
    const on = current(w);
    const pinnable = !!w.order;
    const rows = rowsOf(l, w);
    const free = rows.find((o) => !w.pins.includes(o.value))?.value;
    l.el.setAttribute('aria-activedescendant', `${l.el.id}-${l.at}`);
    l.el.classList.toggle('is-sorting', !!l.drag?.on);
    l.el.innerHTML =
      rows
        .map((o, j) => {
          const pinned = w.pins.includes(o.value);
          const dragged = l.drag?.on && l.drag.value === o.value;
          const p = ['list-option', j === l.at ? 'active' : '', o.value === on ? 'selected' : '', pinned ? 'pinned' : ''].filter(Boolean).join(' ');
          // The first choice under the pins draws the line above it. While a row moves, the line waits.
          const line = pinnable && !l.drag?.on && w.pins.length > 0 && o.value === free ? '<div class="listline" part="list-separator" role="separator" aria-hidden="true"></div>' : '';
          const pin = pinnable
            ? `<button type="button" class="pin${pinned ? ' is-pinned' : ''}" part="pin${pinned ? ' pinned' : ''}" tabindex="-1" aria-pressed="${pinned}" aria-label="${esc(pinned ? `Unpin ${o.label}` : `Pin ${o.label} to the top`)}" data-pin="${esc(o.value)}">${PIN}</button>`
            : '';
          const cls = ['listrow', j === l.at ? 'is-at' : '', o.value === on ? 'is-on' : '', pinnable ? 'is-sortable' : '', dragged ? 'is-dragging' : ''].filter(Boolean).join(' ');
          return `${line}<div class="${cls}" part="${p}" role="option" id="${l.el.id}-${j}" aria-selected="${o.value === on}" data-j="${j}" data-v="${esc(o.value)}">${TICK}<span class="listlabel">${esc(o.label)}</span>${pin}</div>`;
        })
        .join('') + (pinnable ? '<p class="listhint" part="list-hint">Drag to reorder · pin to keep on top</p>' : '');
    if (l.drag?.on) placeDragged();
    else l.el.querySelector(`[data-j="${l.at}"]`)?.scrollIntoView?.({ block: 'nearest' });
  }
  /** Keep the row in hand under the pointer, wherever its slot is now. */
  function placeDragged() {
    const d = listed?.drag;
    if (!listed || !d?.on) return;
    const el = listed.el.querySelector<HTMLElement>('.is-dragging');
    if (!el) return;
    el.style.transform = '';
    const slot = el.getBoundingClientRect().top;
    el.style.transform = `translateY(${d.y - d.grab - slot}px)`;
  }

  /** Keep a visitor's order and pins, and roll in it from now on. */
  function keep(w: Word, order: string[], pins: string[]) {
    if (!w.order) return;
    const at = listed?.key === w.key ? w.options[listed.at]?.value : undefined;
    w.kept = order;
    w.pins = pins;
    arrange(w);
    save(w.order, w.options.map((o) => o.value), w.pins);
    w.turn = indexOf(w);
    w.rows.forEach((r) => r.remove());
    w.rows.clear();
    if (listed && at !== undefined) listed.at = Math.max(0, w.options.findIndex((o) => o.value === at));
    draw();
    drawList();
    hooks.order(asSpec(w), [...w.pins]);
  }
  function togglePin(w: Word, v: string) {
    const values = w.options.map((o) => o.value);
    const pinned = values.filter((x) => w.pins.includes(x));
    const rest = values.filter((x) => !w.pins.includes(x));
    if (w.pins.includes(v)) keep(w, [...pinned.filter((x) => x !== v), v, ...rest], pinned.filter((x) => x !== v));
    else keep(w, [...pinned, v, ...rest.filter((x) => x !== v)], [...pinned, v]);
  }
  /** Move a choice to `to`. Above the line pins it; below unpins it; a pin dropped just under the last pin stays pinned. */
  function moveTo(w: Word, v: string, to: number) {
    const values = w.options.map((o) => o.value).filter((x) => x !== v);
    to = Math.max(0, Math.min(values.length, to));
    const order = [...values.slice(0, to), v, ...values.slice(to)];
    const was = w.pins.includes(v);
    const others = w.pins.filter((x) => x !== v).length;
    const pinned = to < others || (was && to === others);
    keep(w, order, [...order.filter((x) => x !== v && w.pins.includes(x)), ...(pinned ? [v] : [])]);
  }

  function closeList(refocus = false) {
    if (!listed) return;
    const l = listed;
    if (l.drag) stop(l.drag.timer);
    listed = null;
    l.el.remove();
    if (refocus) l.anchor.focus({ preventScroll: true });
    else {
      // The list sits in the top layer, so when it goes the pill gets no leave: the first move off it closes it.
      const away = (e: PointerEvent) => {
        document.removeEventListener('pointermove', away);
        if (!e.composedPath().includes(pill)) {
          stop(hoverTimer);
          hover = { open: false, key: null };
          draw();
        }
      };
      document.addEventListener('pointermove', away, { signal });
    }
    draw();
  }
  function pickFromList(j: number) {
    if (!listed) return;
    const l = listed;
    const w = get(l.key)!;
    const o = w.options[j];
    closeList(l.keyboard);
    if (o && o.value !== current(w)) change(w, o.value, j > indexOf(w) ? 1 : -1, 'list', true);
  }
  function openList(key: string, keyboard: boolean) {
    stop(hoverTimer);
    if (listed) {
      const was = listed.key;
      closeList(keyboard);
      if (was === key) return;
    }
    const w = get(key)!;
    const box = w.el.getBoundingClientRect();
    const el = document.createElement('div');
    el.className = 'pop list';
    el.setAttribute('part', 'list');
    el.id = `slide-select-list-${++uid}`;
    el.setAttribute('role', 'listbox');
    el.setAttribute('aria-label', w.label);
    el.tabIndex = -1;
    placeUnder(el, box, Math.max(248, box.width + 24), 6);
    listed = { key, el, at: indexOf(w), anchor: w.el, keyboard, drag: null, dragged: false };
    popOut(el);
    drawList();
    el.focus({ preventScroll: true });
    const rowAt = (e: Event) => (e.target as Element).closest<HTMLElement>('[data-j]');
    el.addEventListener('pointermove', (e) => {
      const l = listed;
      if (!l) return;
      const d = l.drag;
      if (d && d.id === e.pointerId) {
        if (!d.on) {
          if (Math.abs(e.clientY - d.y0) <= DRAG_GIVE) return;
          // A finger that moves before it has held still is scrolling the list, not dragging.
          if (e.pointerType === 'touch') { stop(d.timer); l.drag = null; return; }
          startDrag();
        }
        d.y = e.clientY;
        sortTo(e.clientY);
        return;
      }
      const j = rowAt(e)?.dataset.j;
      if (j !== undefined && +j !== l.at) { l.at = +j; drawList(); }
    });
    const startDrag = () => {
      const l = listed;
      const d = l?.drag;
      if (!l || !d || d.on) return;
      d.on = true;
      l.dragged = true;
      try { el.setPointerCapture(d.id); } catch { /* the pointer is gone */ }
      navigator.vibrate?.(4);
      drawList();
      const first = el.querySelector<HTMLElement>('.listrow');
      d.top = first?.getBoundingClientRect().top ?? 0;
      d.row = first?.offsetHeight || 34;
      placeDragged();
    };
    const sortTo = (y: number) => {
      const l = listed;
      const d = l?.drag;
      if (!l || !d?.on) return;
      const n = d.order.length;
      const to = Math.max(0, Math.min(n - 1, Math.round((y - d.grab - d.top) / d.row)));
      const from = d.order.indexOf(d.value);
      if (to !== from) {
        d.order.splice(from, 1);
        d.order.splice(to, 0, d.value);
        l.at = to;
        drawList();
      } else placeDragged();
    };
    const drop = (e: PointerEvent) => {
      const l = listed;
      const d = l?.drag;
      if (!l || !d || d.id !== e.pointerId) return;
      stop(d.timer);
      l.drag = null;
      if (!d.on) return;
      const w = get(l.key)!;
      moveTo(w, d.value, d.order.indexOf(d.value));
      // The click that ends a drag isn't a pick.
      later(() => { if (listed) listed.dragged = false; }, 0);
    };
    el.addEventListener('pointerdown', (e) => {
      const l = listed;
      const row = rowAt(e);
      if (!l || !row || e.button > 0 || !get(l.key)?.order || (e.target as Element).closest('[data-pin]')) return;
      const w = get(l.key)!;
      l.dragged = false;
      l.drag = {
        value: row.dataset.v ?? '',
        id: e.pointerId,
        y0: e.clientY,
        y: e.clientY,
        grab: e.clientY - row.getBoundingClientRect().top,
        top: 0,
        row: 0,
        on: false,
        order: w.options.map((o) => o.value),
        timer: e.pointerType === 'touch' ? later(startDrag, DRAG_HOLD) : undefined,
      };
    });
    el.addEventListener('pointerup', drop);
    el.addEventListener('pointercancel', (e) => {
      const l = listed;
      if (!l?.drag || l.drag.id !== e.pointerId) return;
      stop(l.drag.timer);
      l.drag = null;
      drawList();
    });
    // While a finger drags a row, the list doesn't scroll under it.
    el.addEventListener('touchmove', (e) => { if (listed?.drag?.on) e.preventDefault(); }, { passive: false });
    el.addEventListener('click', (e) => {
      const l = listed;
      if (!l) return;
      const w = get(l.key)!;
      const pin = (e.target as Element).closest<HTMLElement>('[data-pin]');
      if (pin) {
        e.stopPropagation();
        togglePin(w, pin.dataset.pin ?? '');
        return;
      }
      if (l.dragged) { l.dragged = false; return; }
      const j = rowAt(e)?.dataset.j;
      if (j !== undefined) pickFromList(+j);
    });
    el.addEventListener('keydown', (e) => {
      if (!listed) return;
      const n = w.options.length;
      // ⌥↑ ⌥↓ move the active choice, as a drag would.
      if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && e.altKey && w.order) {
        const v = w.options[listed.at]?.value;
        if (v !== undefined) moveTo(w, v, listed.at + (e.key === 'ArrowDown' ? 1 : -1));
      }
      else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { listed.at = mod(listed.at + (e.key === 'ArrowDown' ? 1 : -1), n); drawList(); }
      else if (e.key === 'Home') { listed.at = 0; drawList(); }
      else if (e.key === 'End') { listed.at = n - 1; drawList(); }
      else if (e.key === 'Enter' || e.key === ' ') pickFromList(listed.at);
      else if (e.key === 'Escape' || e.key === 'Tab') closeList(listed.keyboard);
      else return;
      e.preventDefault();
      e.stopPropagation();
    });
    draw();
  }
  // A press anywhere else closes the list; a press on its own word toggles it from there.
  document.addEventListener('pointerdown', (e) => {
    if (!listed) return;
    const path = e.composedPath();
    if (path.includes(listed.el) || path.includes(listed.anchor)) return;
    closeList();
  }, { capture: true, signal });
  // Anything scrolling (the page or a box around it) leaves the list behind, so it closes.
  document.addEventListener('scroll', () => closeList(), { capture: true, passive: true, signal });
  addEventListener('resize', () => closeList(), { passive: true, signal });

  /* ---------- Pointer ---------- */

  const wordAt = (e: Event) => (e.target as Element).closest?.<HTMLElement>('[data-word]')?.dataset.word ?? null;

  pill.addEventListener('pointerenter', (e) => {
    if (e.pointerType === 'touch' || hooks.disabled()) return;
    stop(hoverTimer);
    pointed = wordAt(e);
    hoverTimer = later(() => {
      hover = { open: true, key: pointed };
      draw();
      const w = get(pointed);
      if (w) hooks.peek(asSpec(w));
    }, PEEK_DELAY);
  }, { signal });

  pill.addEventListener('pointermove', (e) => {
    if (press && press.id === e.pointerId) {
      const dy = e.clientY - press.y;
      if (!fan) {
        if (dy > 6) {
          stop(press.timer);
          fanOut(press.key);
        }
        return;
      }
      const n = get(fan.key)?.options.length ?? 0;
      const at = Math.max(0, Math.min(n - 1, Math.floor((e.clientY - fan.top - 4) / fan.row)));
      if (e.clientY > fan.top && at !== fan.at) {
        navigator.vibrate?.(4);
        fan.at = at;
        drawFan();
      }
      return;
    }
    if (drag) {
      if (drag.id !== e.pointerId) return;
      const dy = e.clientY - drag.y;
      if (Math.abs(dy) > 6) drag.moved = true;
      // 8px of give before the first step, then one step every 28px.
      const want = Math.abs(dy) < GIVE ? 0 : Math.sign(dy) * (1 + Math.trunc((Math.abs(dy) - GIVE) / STEP_PX));
      while (drag.applied !== want) {
        const dir = want > drag.applied ? 1 : -1;
        drag.applied += dir;
        step(drag.key, dir, 'drag');
      }
      return;
    }
    if (e.pointerType === 'touch') return;
    const key = wordAt(e);
    if (!key) return;
    if (stick && stick !== key && (e.movementX || e.movementY)) stick = null;
    pointed = key;
    if (hover.open && key !== hover.key) {
      hover = { open: true, key };
      draw();
      hooks.peek(asSpec(get(key)!));
    }
  }, { signal });

  pill.addEventListener('pointerleave', (e) => {
    if (e.pointerType === 'touch' || drag) return;
    stop(hoverTimer);
    if (!hover.open) return;
    hover = { open: false, key: null };
    draw();
  }, { signal });

  const endDrag = (id: number) => {
    const d = drag;
    if (!d || d.id !== id) return null;
    drag = null;
    const w = get(d.key);
    if (d.moved && w && w.shown !== null) w.commit = later(() => commit(w, 'drag'), SETTLE);
    return d;
  };

  pill.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !e.isPrimary || drag || hooks.disabled()) return;
    const key = wordAt(e);
    if (!key) return;
    try { pill.setPointerCapture(e.pointerId); } catch { /* gone already */ }
    if (e.pointerType === 'touch') {
      if (press) stop(press.timer);
      press = { key, y: e.clientY, id: e.pointerId, timer: later(() => fanOut(key), 180) };
      return;
    }
    drag = { key, y: e.clientY, applied: 0, moved: false, id: e.pointerId };
  }, { signal });

  pill.addEventListener('pointerup', (e) => {
    if (press && press.id === e.pointerId) {
      const p = press;
      const w = get(p.key);
      const picked = fan && w ? w.options[fan.at] : undefined;
      const hadFan = !!fan;
      letGo();
      if (!w) return;
      // Let go on a choice and you're there; a quick tap steps to the next.
      if (!hadFan) step(p.key, 1, 'touch', true);
      else if (picked && picked.value !== current(w)) {
        change(w, picked.value, w.options.indexOf(picked) > indexOf(w) ? 1 : -1, 'touch', true);
      }
      return;
    }
    const d = endDrag(e.pointerId);
    if (!d || d.moved) return;
    // A press on a peek rolls to it: above is the one before, below the one after.
    const w = get(d.key);
    const box = w?.el.getBoundingClientRect();
    const n = w?.options.length ?? 0;
    if (box && hot() === d.key && n > 1) {
      const dir = e.clientY < box.top ? -1 : e.clientY > box.bottom ? 1 : 0;
      if (dir === 1 || (dir === -1 && n > 2)) {
        step(d.key, dir, 'peek', true);
        return;
      }
    }
    if (w && lists(w)) {
      openList(d.key, false);
      return;
    }
    step(d.key, 1, 'press');
  }, { signal });

  pill.addEventListener('pointercancel', (e) => {
    if (press?.id === e.pointerId) letGo();
  }, { signal });
  pill.addEventListener('lostpointercapture', (e) => {
    if (press?.id === e.pointerId && !fan) letGo();
    endDrag(e.pointerId);
  }, { signal });

  /* ---------- Wheel and trackpad: one gesture, one step, momentum tail included ---------- */

  /*
   * Point first. A swipe that arrives over a closed sentence is the page's, so scrolling past it never
   * rolls a word; it stays the page's until it rests. A swipe that starts with the pointer on a word is
   * the word's, even before the peeks show. Once open, any swipe over it rolls the word you're on, so the
   * pointer can't slip off a word that shrank and leave the swipe to nothing. Whatever the component takes,
   * it takes whole: it never scrolls the page or a box around it.
   */
  let pageSwipe: number | null = null;
  // A swipe scrolling the page that carries this sentence under the pointer is still the page's.
  addEventListener('wheel', (e) => { if (!e.composedPath().includes(pill)) pageSwipe = e.timeStamp; }, { passive: true, capture: true, signal });
  let leaning: HTMLElement | null = null;
  let leanRest: number | undefined;
  const lean = (key: string | null, by: number) => {
    const el = key ? get(key)?.el ?? null : null;
    if (leaning && leaning !== el) leaning.style.removeProperty('--lean');
    leaning = el;
    stop(leanRest);
    if (!el || reduced()) return;
    if (by) {
      el.style.setProperty('--lean', `${by * LEAN}px`);
      // A swipe that stops short of a step settles back.
      leanRest = later(() => el.style.removeProperty('--lean'), SWIPE_PAUSE);
    } else el.style.removeProperty('--lean');
  };
  pill.addEventListener(
    'wheel',
    (e) => {
      if (e.ctrlKey || hooks.disabled()) return;
      const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      if (!delta) return;
      if (pageSwipe !== null && e.timeStamp - pageSwipe < PAGE_SWIPE_REST) {
        pageSwipe = e.timeStamp;
        return;
      }
      pageSwipe = null;
      // A swipe that starts with the pointer resting on a word is meant for it, even before the peeks
      // show; one that starts anywhere else on a closed sentence is the page's.
      if (!isOpen() && !wordAt(e)) {
        pageSwipe = e.timeStamp;
        return;
      }
      const stuck = stick && get(stick) ? stick : null;
      const key = stuck ?? wordAt(e) ?? hot() ?? pointed ?? wheel?.key ?? null;
      const w = key ? get(key) : undefined;
      e.preventDefault();
      if (!key || !w || w.options.length < 2) return;
      if (hot() !== key && !held) {
        stop(hoverTimer);
        hover = { open: true, key };
        draw();
      }
      const direction = Math.sign(delta);
      if (e.deltaMode !== WheelEvent.DOM_DELTA_PIXEL) {
        wheel = null;
        step(key, direction, 'wheel');
        return;
      }
      const magnitude = Math.abs(delta);
      const prev = wheel;
      const elapsed = prev ? e.timeStamp - prev.at : Infinity;
      const sameDir = prev?.direction === direction;
      // Pixel-mode mouse notches arrive as repeated, equal impulses: each one is a step.
      const notch = !!prev && sameDir && magnitude >= 50 && magnitude === prev.magnitude && elapsed >= 40;
      // A new push while the last swipe still coasts: the deltas jump back up, a beat after the step.
      const renewed = !!prev && sameDir && prev.stepped && e.timeStamp - prev.steppedAt >= 110 && magnitude >= 8 && magnitude >= prev.magnitude * 1.6;
      // Turning the other way is a new swipe; a flicker of a pixel or two at the end of one isn't.
      const reversed = !!prev && !sameDir && magnitude >= 6;
      const fresh = !prev || prev.key !== key || elapsed >= SWIPE_PAUSE || notch || renewed || reversed;
      if (!fresh && !sameDir) {
        prev!.at = e.timeStamp;
        return;
      }
      const g: Wheel = fresh ? { key, at: e.timeStamp, direction, magnitude, distance: 0, stepped: false, steppedAt: 0 } : prev!;
      g.at = e.timeStamp;
      g.magnitude = magnitude;
      wheel = g;
      if (g.stepped) return;
      g.distance += magnitude;
      if (g.distance < SWIPE_DISTANCE) {
        lean(key, direction * Math.min(1, g.distance / SWIPE_DISTANCE));
        return;
      }
      g.stepped = true;
      g.steppedAt = e.timeStamp;
      stick = key;
      lean(key, 0);
      step(key, direction, 'wheel');
    },
    { passive: false, signal },
  );

  /* ---------- Focus and keys ---------- */

  // Only focus the keyboard brought opens the sentence; a press with the pointer leaves none behind to hold it open.
  pill.addEventListener('focusin', (e) => {
    if ((e.target as Element).matches(':focus-visible')) {
      focusKey = wordAt(e);
      draw();
    }
  }, { signal });
  pill.addEventListener('focusout', (e) => {
    if (!pill.contains(e.relatedTarget as Node)) {
      focusKey = null;
      draw();
    }
  }, { signal });

  pill.addEventListener('keydown', (e) => {
    if (hooks.disabled()) return;
    const key = wordAt(e);
    if (e.key === 'Escape' && isOpen()) {
      if (!cancel(key ?? hot())) {
        (e.target as HTMLElement).blur();
        close();
      }
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    if (!key) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      const all = [...pill.querySelectorAll<HTMLElement>('[data-word]')];
      const at = all.findIndex((el) => el.dataset.word === key);
      const next = all[at + (e.key === 'ArrowRight' ? 1 : -1)];
      if (!next) return;
      next.focus({ preventScroll: true });
    } else {
      if ((e.key === 'Enter' || e.key === ' ') && lists(get(key))) {
        openList(key, true);
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') step(key, 1, 'key');
      else if (e.key === 'ArrowUp') step(key, -1, 'key');
      else if (e.key === 'Home') toUsual(key);
      else if (e.ctrlKey || e.altKey || e.metaKey || e.isComposing || !/^[\p{L}\p{N}]$/u.test(e.key) || !typeToJump(key, e.key)) return;
      // A word focused by a pointer opens when you use its keyboard controls.
      focusKey = key;
      draw();
    }
    e.preventDefault();
    e.stopPropagation();
  }, { signal });

  // A wheel can open the peeks without focus, so Esc listens on the page too.
  document.addEventListener('keydown', (e) => {
    if (!isOpen() || e.defaultPrevented || e.key !== 'Escape' || pill.contains(root.activeElement)) return;
    if (cancel(hot())) e.preventDefault();
    else if (hover.open) { close(); e.preventDefault(); }
  }, { signal });

  draw();
  // Measure once fonts settle, so the first roll eases from the right width.
  document.fonts?.ready.then(() => {
    if (signal.aborted) return;
    pillWidth = pill.getBoundingClientRect().width;
    words.forEach((w) => (w.measured = w.el.classList.contains('is-hidden') ? 0 : w.slot.getBoundingClientRect().width));
  });

  return {
    destroy: () => {
      off.abort();
      timers.forEach((t) => clearTimeout(t));
      timers.clear();
      letGo();
      listed?.el.remove();
      listed = null;
      pill.remove();
      if (wasOpen) hooks.toggle(false);
    },
    value: (key) => get(key)?.value,
    keys: () => words.map((w) => w.key),
    isOpen,
    set: (key, value, how = 'api') => {
      const w = get(key);
      if (!w || !w.options.some((o) => o.value === value)) return;
      stop(w.commit);
      w.shown = null;
      w.lockedWidth = undefined;
      const changed = w.value !== value;
      w.value = value;
      roll = null;
      draw();
      if (changed && how !== 'api') { hooks.input(asSpec(w), how); hooks.change(asSpec(w), how); }
      else if (changed) hooks.change(asSpec(w), how);
    },
    reset: () => {
      const moved: Word[] = [];
      words.forEach((w) => {
        stop(w.commit);
        if (current(w) !== w.usual || w.value !== w.usual) moved.push(w);
        w.shown = null;
        w.lockedWidth = undefined;
        w.value = w.usual;
      });
      roll = null;
      draw();
      moved.forEach((w) => { hooks.input(asSpec(w), 'reset'); hooks.change(asSpec(w), 'reset'); });
    },
    hold: (key) => { held = key; draw(); },
    choices: (key, options, value, usual) => {
      const w = get(key);
      if (!w) return;
      stop(w.commit);
      w.base = options;
      arrange(w);
      options = w.options;
      w.usual = usual;
      w.value = value;
      w.shown = null;
      w.lockedWidth = undefined;
      w.turn = Math.max(0, options.findIndex((o) => o.value === value));
      w.rows.forEach((r) => r.remove());
      w.rows.clear();
      w.chip.classList.toggle('has-roll', options.length > 1);
      w.el.setAttribute('aria-valuemax', String(options.length));
      if (options.length > 1) w.el.setAttribute('aria-keyshortcuts', 'ArrowUp ArrowDown Home');
      else w.el.removeAttribute('aria-keyshortcuts');
      roll = null;
      draw();
    },
  };
}

/* ---------- The element ---------- */

const optionsOf = (parent: ParentNode): Choice[] =>
  [...parent.querySelectorAll<HTMLOptionElement>(':scope > option, :scope > optgroup > option')].map((o) => ({ value: o.value, label: (o.label || o.textContent || o.value).trim() }));
/** A word's usual: the option marked `selected` in the markup, else the first. */
const usualOf = (parent: ParentNode, options: Choice[]) =>
  parent.querySelector<HTMLOptionElement>(':scope > option[selected], :scope > optgroup > option[selected]')?.value ?? options[0]?.value ?? '';

/**
 * `<slide-select>`
 *
 * Words come from the `<select>` elements inside it, one word each:
 *
 * ```html
 * <slide-select label="Work filters">
 *   <span slot="lead">Work</span>
 *   <select name="whose" aria-label="Whose work" data-always>
 *     <option selected>Everyone</option><option>Mine</option><option>Unassigned</option>
 *   </select>
 *   <select name="status" aria-label="Status">…</select>
 * </slide-select>
 * ```
 *
 * Or, for a single word, put the `<option>`s straight inside it:
 *
 * ```html
 * <slide-select name="speed" label="Playback speed" value="1×">
 *   <option>0.5×</option><option selected>1×</option><option>2×</option>
 * </slide-select>
 * ```
 *
 * The option marked `selected` is the word's usual (where `Home` and `reset()` take it); a word at its
 * usual hides until the sentence is pointed at, unless the select has `data-always` or `data-view`
 * or the element has `show-all`. A `data-view` word names where you are: it always shows, and a press
 * opens every choice in a list. Give it `data-order` (a key, else its name) too and the visitor can drag
 * that list into their own order and pin choices above a line; the roll follows it, and it's kept in
 * localStorage under `slide-select:order:<key>`.
 *
 * @fires input - Each time a word moves, settled or not. `detail: { name, value, label, how }`.
 * @fires change - Once a word's choice settles. `detail: { name, value, label, how }`.
 * @fires peek - A pointer resting on a word opened its peeks. `detail: { name, value }`.
 * @fires order - A visitor dragged or pinned a choice in a `data-order` list. `detail: { name, order, pins }`.
 * @fires toggle - The sentence opened or closed (pointed at, focused or held). Read `open`.
 *
 * @csspart base - The pill.
 * @csspart lead - What leads the sentence (the `lead` slot).
 * @csspart rule - The hairline after a lead with a name.
 * @csspart separator - The dot between words.
 * @csspart word - A word. With `hot` while it peeks, `set` when it shows its choice, `view`, `pending` while rolling.
 * @csspart chip - The raised chip behind a word that peeks.
 * @csspart choice - A row of the drum. With `current`, `peek` (a neighbor showing) or `usual`.
 * @csspart chevron - The arrow beside a peek.
 * @csspart position - Where you are in the roll.
 * @csspart dot - A dot of `position` (5 choices or fewer). With `current`.
 * @csspart track - The track of `position` (6 choices or more).
 * @csspart thumb - Where you are on the track.
 * @csspart list - Every choice of a view word, after a press.
 * @csspart list-option - A row of the list. With `active`, `selected` and `pinned`.
 * @csspart check - The tick on the selected row of the list.
 * @csspart pin - A row's pin, in a `data-order` list. With `pinned`.
 * @csspart list-separator - The line under the pins.
 * @csspart list-hint - "Drag to reorder · pin to keep on top".
 * @csspart fan - A finger's list, while it's down.
 * @csspart fan-option - A row of the fan. With `active` and `selected`.
 *
 * @slot lead - What leads the sentence: a name, an icon.
 *
 * @cssproperty --slide-select-ink - Text and the words that show a choice.
 * @cssproperty --slide-select-muted - Words at their usual, peeks and separators.
 * @cssproperty --slide-select-surface - The pill's fill.
 * @cssproperty --slide-select-raised - The chip, the list and the fan.
 * @cssproperty --slide-select-border - Hairlines.
 * @cssproperty --slide-select-shadow - The pill's shadow, after its hairline.
 * @cssproperty --slide-select-accent - Where-you-are, the list's tick, a finger's row and the focus ring.
 * @cssproperty --slide-select-on-accent - Text on the accent.
 * @cssproperty --slide-select-focus-ring - The focus ring, when it shouldn't be the accent.
 * @cssproperty --slide-select-radius - The pill's corners.
 * @cssproperty --slide-select-chip-radius - The chip's corners.
 * @cssproperty --slide-select-duration - How long a roll takes (180ms).
 * @cssproperty --slide-select-ease - How a roll eases.
 */
export class SlideSelectElement extends HTMLElement {
  static formAssociated = true;
  static get observedAttributes() {
    return ['label', 'aria-label', 'show-all', 'disabled', 'value', 'name'];
  }

  #root: ShadowRoot;
  #internals: ElementInternals | null;
  #core: Core | null = null;
  #specs: Spec[] = [];
  #observer: MutationObserver;
  #queued = false;
  #open = false;
  #builtLabel = '';
  #formDisabled = false;

  constructor() {
    super();
    this.#root = this.attachShadow({ mode: 'open', delegatesFocus: false });
    const sheet = document.createElement('style');
    sheet.textContent = styles;
    this.#root.append(sheet);
    let internals: ElementInternals | null = null;
    try { internals = this.attachInternals(); } catch { /* not form associated here */ }
    this.#internals = internals;
    this.#observer = new MutationObserver(() => this.#queue());
  }

  connectedCallback() {
    this.#observer.observe(this, { childList: true, subtree: true, attributes: true, characterData: true });
    this.#build();
  }

  disconnectedCallback() {
    this.#observer.disconnect();
    this.#core?.destroy();
    this.#core = null;
  }

  attributeChangedCallback(name: string, was: string | null, now: string | null) {
    if (was === now || !this.isConnected) return;
    if (name === 'value') {
      const key = this.#specs[0]?.key;
      if (key !== undefined && now !== null) this.#core?.set(key, now);
      return;
    }
    if (name === 'disabled') {
      this.#disable();
      return;
    }
    this.#queue();
  }

  /* ---------- Reading the words ---------- */

  #read(): Spec[] {
    const selects = [...this.querySelectorAll<HTMLSelectElement>(':scope > select')];
    if (selects.length) {
      return selects.map((s, i) => {
        const options = optionsOf(s);
        return {
          key: s.name || s.id || `word-${i + 1}`,
          label: s.getAttribute('aria-label') || s.title || s.name || '',
          options,
          value: s.value || usualOf(s, options),
          usual: usualOf(s, options),
          view: s.hasAttribute('data-view'),
          always: s.hasAttribute('data-always'),
          order: s.hasAttribute('data-order') ? s.getAttribute('data-order') || s.name || s.id || null : null,
          source: s,
        };
      });
    }
    const options = optionsOf(this);
    if (!options.length) return [];
    const usual = usualOf(this, options);
    const want = this.getAttribute('value');
    return [{
      key: this.getAttribute('name') || 'value',
      label: this.#label(),
      options,
      value: want !== null && options.some((o) => o.value === want) ? want : usual,
      usual,
      view: this.hasAttribute('data-view'),
      always: true,
      order: this.hasAttribute('data-order') ? this.getAttribute('data-order') || this.getAttribute('name') || null : null,
      source: null,
    }];
  }

  #label() {
    return this.getAttribute('label') ?? this.getAttribute('aria-label') ?? '';
  }

  #queue() {
    if (this.#queued) return;
    this.#queued = true;
    queueMicrotask(() => {
      this.#queued = false;
      if (this.isConnected) this.#update();
    });
  }

  /** Words added, removed or renamed rebuild the sentence; a word whose choices changed keeps its place. */
  #update() {
    const next = this.#read();
    const prev = this.#specs;
    const same = this.#core && this.#builtLabel === this.#label() && next.length === prev.length && next.every((s, i) => s.key === prev[i].key && s.label === prev[i].label && s.view === prev[i].view && s.always === prev[i].always && s.order === prev[i].order);
    if (!same) {
      this.#build(next);
      return;
    }
    next.forEach((s, i) => {
      const p = prev[i];
      const opts = JSON.stringify(s.options) !== JSON.stringify(p.options);
      if (opts || s.usual !== p.usual) {
        const keep = this.#core!.value(s.key);
        const value = keep !== undefined && s.options.some((o) => o.value === keep) ? keep : s.value;
        this.#core!.choices(s.key, s.options, value, s.usual);
        s.value = value;
        this.#sync(s.key, value);
      } else s.value = this.#core!.value(s.key) ?? s.value;
      s.source = s.source ?? p.source;
    });
    this.#specs = next;
  }

  #build(specs = this.#read()) {
    this.#core?.destroy();
    this.#core = null;
    this.#specs = specs;
    this.#builtLabel = this.#label();
    if (!specs.length) return;
    this.#core = mount(this.#root, this, specs, this.#label(), {
      input: (w, how) => {
        this.dispatchEvent(new CustomEvent<SlideSelectDetail>('input', { bubbles: true, composed: true, detail: this.#detail(w, how) }));
      },
      change: (w, how) => {
        this.#sync(w.key, w.value);
        this.dispatchEvent(new CustomEvent<SlideSelectDetail>('change', { bubbles: true, detail: this.#detail(w, how) }));
      },
      peek: (w) => {
        this.dispatchEvent(new CustomEvent<SlideSelectPeekDetail>('peek', { bubbles: true, detail: { name: w.key, value: w.value } }));
      },
      order: (w, pins) => {
        this.dispatchEvent(new CustomEvent<SlideSelectOrderDetail>('order', { bubbles: true, detail: { name: w.key, order: w.options.map((o) => o.value), pins } }));
      },
      toggle: (open) => {
        this.#open = open;
        try {
          if (open) this.#internals?.states?.add('open');
          else this.#internals?.states?.delete('open');
        } catch { /* custom states not supported */ }
        this.dispatchEvent(new Event('toggle'));
      },
      showAll: () => this.hasAttribute('show-all'),
      disabled: () => this.disabled,
    });
    this.#disable();
    this.#formValue();
  }

  #detail(w: Spec, how: How): SlideSelectDetail {
    return { name: w.key, value: w.value, label: w.options.find((o) => o.value === w.value)?.label ?? w.value, how };
  }

  /** Keep the <select> a word came from, and the form, in step with it. */
  #sync(key: string, value: string) {
    const spec = this.#specs.find((s) => s.key === key);
    if (!spec) return;
    spec.value = value;
    if (spec.source && spec.source.value !== value) spec.source.value = value;
    this.#formValue();
  }

  #formValue() {
    if (!this.#internals) return;
    // Words read from a <select> submit through it; a word of the element's own submits through the element.
    const own = this.#specs.filter((s) => !s.source);
    if (!own.length) { this.#internals.setFormValue(null); return; }
    const data = new FormData();
    own.forEach((s) => data.append(s.key, s.value));
    this.#internals.setFormValue(own.length === 1 ? own[0].value : data);
  }

  #disable() {
    const off = this.disabled;
    this.#root.querySelectorAll<HTMLElement>('[data-word]').forEach((el) => {
      el.tabIndex = off ? -1 : 0;
      if (off) el.setAttribute('aria-disabled', 'true');
      else el.removeAttribute('aria-disabled');
    });
  }

  /* ---------- Form ---------- */

  formResetCallback() { this.reset(); }
  formDisabledCallback(off: boolean) {
    this.#formDisabled = off;
    this.#disable();
  }

  /* ---------- API ---------- */

  /** The first word's value: for a one-word slide-select, its value. */
  get value(): string {
    const first = this.#specs[0];
    if (!first) return '';
    return this.#core?.value(first.key) ?? first.value;
  }
  set value(v: string) {
    const k = this.#specs[0]?.key;
    if (k !== undefined) this.#core?.set(k, v);
  }

  /** Every word's value, by name. */
  get values(): Record<string, string> {
    return Object.fromEntries(this.#specs.map((s) => [s.key, this.#core?.value(s.key) ?? s.value]));
  }

  /** The words' names, in order. */
  get names(): string[] {
    return this.#specs.map((s) => s.key);
  }

  /** Whether the sentence is open: pointed at, focused or held. */
  get open(): boolean {
    return this.#open;
  }

  get disabled(): boolean {
    return this.hasAttribute('disabled') || this.#formDisabled;
  }
  set disabled(v: boolean) {
    this.toggleAttribute('disabled', v);
  }

  get name(): string {
    return this.getAttribute('name') ?? '';
  }
  set name(v: string) {
    this.setAttribute('name', v);
  }

  get label(): string {
    return this.#label();
  }
  set label(v: string) {
    this.setAttribute('label', v);
  }

  /** A word's value. */
  get(name: string): string | undefined {
    return this.#core?.value(name);
  }

  /** Set a word's value. Fires `change` (not `input`) if it moved. */
  set(name: string, value: string): void {
    this.#core?.set(name, value);
  }

  /** Every word back to its usual. Fires `input` and `change` for each word that moved. */
  reset(): void {
    this.#core?.reset();
  }

  /** Hold a word open, peeks showing, as if pointed at. `null` lets go. */
  hold(name: string | null): void {
    this.#core?.hold(name);
  }

  /**
   * Give a word new choices: a menu whose items follow another word. Rewrites the word's `<select>`
   * (or the element's own options), so the markup stays the truth.
   */
  setChoices(name: string, choices: Choice[], value: string = choices[0]?.value ?? '', usual: string = value): void {
    const spec = this.#specs.find((s) => s.key === name);
    if (!spec) return;
    const parent: HTMLElement = spec.source ?? this;
    parent.querySelectorAll(':scope > option, :scope > optgroup').forEach((o) => o.remove());
    for (const c of choices) {
      const o = document.createElement('option');
      o.value = c.value;
      o.textContent = c.label;
      if (c.value === usual) o.setAttribute('selected', '');
      parent.append(o);
    }
    if (spec.source) spec.source.value = value;
    this.#observer.takeRecords();
    this.#core?.choices(name, choices, value, usual);
    spec.options = choices;
    spec.usual = usual;
    spec.value = value;
    this.#formValue();
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'slide-select': SlideSelectElement;
  }
  interface HTMLElementEventMap {
    peek: CustomEvent<SlideSelectPeekDetail>;
    order: CustomEvent<SlideSelectOrderDetail>;
  }
}
