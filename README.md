# Slide Select

Slide Select is a compact hybrid selector inspired by game UI.

**Created by [Derek Castelli](https://heyderekj.com)**

> Still being fine-tuned inside [Koati](https://github.com/heyderekj/koati), and not on npm yet.

## Status

- [x] Named the pattern **Slide Select**
- [x] Private repo created
- [x] Port the real implementation from Koati (as of "Slide select, calmer", Dec 2026)
- [x] Keyboard + touch scrubbing
- [x] `input` / `change` events
- [x] Styling API (CSS variables / parts)
- [ ] Showcase page at [heyderekj.com/slideselect](https://heyderekj.com/slideselect) switched to this package
- [ ] Public npm release (`@heyderekj/slide-select`)

## Use it

```js
import '@heyderekj/slide-select'; // defines <slide-select>
```

A sentence is a `<slide-select>` with a `<select>` for each word. Before the script loads (or without it), they are plain selects; once it loads, they become words you roll in place, and the selects stay in step, so a form submits them as usual.

```html
<slide-select label="Work filters">
  <span slot="lead">Work</span>
  <select name="whose" aria-label="Whose work" data-always>
    <option selected>Everyone</option>
    <option>Mine</option>
    <option>Unassigned</option>
  </select>
  <select name="status" aria-label="Status">
    <option selected>Open</option>
    <option>Waiting on me</option>
    <option>Done</option>
  </select>
</slide-select>
```

For one word, put the options straight inside it. It takes part in forms by its `name`:

```html
<slide-select name="speed" label="Playback speed">
  <option>0.5×</option>
  <option selected>1×</option>
  <option>2×</option>
</slide-select>
```

- The option marked `selected` is the word's **usual**: where `Home` and `reset()` take it.
- A word at its usual hides until the sentence is pointed at or focused. `data-always` on a select keeps it showing; `show-all` on the element keeps every word showing.
- `data-view` marks the word that names where you are. It always shows, and a press opens every choice in a list.
- `data-order` on a view word lets each visitor drag its list into their own order and pin choices above a line. The roll and the swipe follow that order. It's kept in `localStorage` under `slide-select:order:<key>`, where the key is the attribute's value, or else the word's name.
- `slot="lead"` leads the sentence: a name, an icon. A lead with text gets a hairline after it.

### How it moves

- Hover a word and its neighbors peek above and below after 150ms.
- A wheel notch or trackpad swipe that **starts on a word** rolls it one step. A swipe that was already scrolling the page passes over without rolling, until it rests. Whatever the component takes, it takes whole: it never scrolls the page or a box around it, and its waiting choices are clipped while it rests so they never give a scroll box room to scroll.
- While the sentence is open it holds still: a `data-view` word keeps the room of its widest choice, the sentence never shrinks, and the wheel stays with the word you were rolling until you point at another. It eases back to fit when it closes.
- Press to step on, press a peek to roll to it, or drag up and down to scrub.
- A finger presses a word and its choices drop under it: slide to one and let go. A quick tap steps.
- ↑ ↓ roll, ← → move between words, Enter steps (or opens a view's list, where ⌥↑ ⌥↓ move a choice in a `data-order` list), Home goes back to the usual, Esc cancels a roll or closes, and typing jumps (5+ choices).

## Events

| Event | When | `event.detail` |
| --- | --- | --- |
| `input` | Each time a word moves, settled or not, while rolling. | `{ name, value, label, how }` |
| `change` | Once a word's choice settles, 250ms after the last move (at once for a press on a peek, a pick from a list, or a finger). | `{ name, value, label, how }` |
| `peek` | A pointer resting on a word opened its peeks. | `{ name, value }` |
| `order` | A visitor dragged or pinned a choice in a `data-order` list. | `{ name, order, pins }` |
| `toggle` | The sentence opened or closed. Read `el.open`. | |

`how` says what moved it: `wheel`, `press`, `peek`, `drag`, `key`, `type`, `touch`, `list`, `reset` or `api`.

```js
const filters = document.querySelector('slide-select');
filters.addEventListener('input', (e) => preview(e.detail.name, e.detail.value));
filters.addEventListener('change', (e) => load(filters.values));
```

## Properties and methods

| | |
| --- | --- |
| `value` | The first word's value: for a one-word slide-select, its value. Settable. |
| `values` | Every word's value, by name. |
| `names` | The words' names, in order. |
| `open` | Whether the sentence is open: pointed at, focused or held. |
| `disabled`, `name`, `label` | Reflect their attributes. |
| `get(name)` / `set(name, value)` | Read or set one word. `set` fires `change` if it moved. |
| `reset()` | Every word back to its usual. Fires `input` and `change` for each that moved. |
| `hold(name)` | Hold a word open, peeks showing, as if pointed at. `hold(null)` lets go. |
| `setChoices(name, choices, value?, usual?)` | Give a word new choices (a menu whose items follow another word). Rewrites its select, so the markup stays the truth. |

Changing the selects or options yourself works too: the element watches them.

## Styling

Everything you may want to change is a custom property or a part. Type size follows `font-size` on the element (14px by default), and the font is inherited.

```css
slide-select {
  --slide-select-accent: #ea580c;
  --slide-select-surface: #fff7ed;
}
slide-select::part(word set) { color: #9a3412; }
slide-select::part(list) { border-radius: 10px; }
```

| Custom property | What it colors or sizes |
| --- | --- |
| `--slide-select-ink` | Text, and words that show a choice. |
| `--slide-select-muted` | Words at their usual, peeks and separators. |
| `--slide-select-surface` | The pill's fill. |
| `--slide-select-raised` | The chip behind a peeking word, the list and the fan. |
| `--slide-select-border` | Hairlines. |
| `--slide-select-shadow` | The pill's shadow, after its hairline. |
| `--slide-select-accent` | Where-you-are, the list's tick, a finger's row, the focus ring. Defaults to the ink. |
| `--slide-select-on-accent` | Text on the accent. |
| `--slide-select-focus-ring` | The focus ring, when it shouldn't be the accent. |
| `--slide-select-radius` / `--slide-select-chip-radius` | Corners of the pill and of the chip. |
| `--slide-select-duration` / `--slide-select-ease` | How a roll moves (180ms, ease-out). |

Colors default to `light-dark()` pairs, so they follow the page's `color-scheme`.

| Part | Is | Also carries |
| --- | --- | --- |
| `base` | The pill. | `open` |
| `lead`, `rule`, `separator` | What leads, the hairline after it, the dot between words. | |
| `word` | A word. | `hot` (peeking), `set` (showing a choice), `view`, `pending` (rolling) |
| `chip` | The raised chip behind a peeking word. | |
| `choice` | A row of the drum. | `current`, `peek`, `usual` |
| `chevron` | The arrow beside a peek. | |
| `position`, `dot`, `track`, `thumb` | Where you are: dots for 5 choices or fewer, a track for more. | `current` on a dot |
| `list`, `list-option`, `check` | Every choice of a view word, after a press. | `active`, `selected`, `pinned` on an option |
| `pin`, `list-separator`, `list-hint` | In a `data-order` list: a row's pin, the line under the pins, and its hint. | `pinned` on a pin |
| `fan`, `fan-option` | A finger's list, while it's down. | `active`, `selected` on an option |

Match a state by naming both: `::part(word hot)`. The element also has a `:state(open)` custom state where the browser supports it.

## Without JavaScript: `slide-select.css`

The same sentence, from radio buttons and one stylesheet, with no script at all. Each word is a `<fieldset>` of radios, so it's a form like any other.

```html
<link rel="stylesheet" href="@heyderekj/slide-select/slide-select.css">

<div class="slide-select-css" role="group" aria-label="Coffee order">
  <span class="ssc-lead">Order</span>
  <fieldset class="ssc-word">
    <legend>Size</legend>
    <input type="radio" name="size" value="small" id="size-1"><label class="ssc-choice" for="size-1">Small</label><label class="ssc-hit" for="size-1"></label>
    <input type="radio" name="size" value="regular" id="size-2" checked><label class="ssc-choice" for="size-2">Regular</label><label class="ssc-hit" for="size-2"></label>
    <input type="radio" name="size" value="large" id="size-3"><label class="ssc-choice" for="size-3">Large</label><label class="ssc-hit" for="size-3"></label>
  </fieldset>
</div>
```

- Each choice is a radio, its label (`ssc-choice`), and an empty second label (`ssc-hit`). Whichever choice comes next lays its empty label over the word, so a press on the word steps on, and the last steps back to the first.
- The radio with `checked` in the markup is the usual. A word at its usual hides until the sentence is pointed at or focused. `ssc-always` on a word keeps it showing, and `ssc-show-all` on the sentence keeps every word showing. On a phone, every word shows, as in the component.
- A view word (`ssc-view`) opens every choice in a list instead. Give it a `<button class="ssc-open" popovertarget="…">` and a `<div class="ssc-list" popover>` of `<label for="…">` rows, in the same order as the radios, in place of the empty labels. The list sits under the word with anchor positioning, or in the middle of the screen where that isn't supported.
- It takes the same `--slide-select-*` custom properties.

**What CSS keeps:** the pill, the chip, peeks after 150ms with their chevrons, rolling with the same 180ms ease, a lean as you press, press to step, press a peek, Tab and the arrow keys, hiding at the usual, the view list with its tick, and the form value.

**What needs the component:** one swipe for one step, drag to scrub, a finger's fan, typing to jump, the 250ms settle and Esc to cancel, the pill easing to each word's width, closing the list on a pick, pins and your own order, and events of its own. Listen for the radios' `change` instead.

The demo is at `/demo/css.html`.

## Develop

```sh
npm install
npm run build   # tsc → dist/
npm run demo    # builds, then serves the repo; open /demo/
```

## Inspiration

Slide Select draws heavy inspiration from PlayStation's **XMB** (XrossMediaBar) — the iconic menu system on PS3, PSP, and PS4. In the XMB, selecting a category on the horizontal bar reveals a vertical column of options that peek above and below the current choice, letting you roll through them in place.

Similar compact “show the current choice and peek at its neighbors” selectors appear across many console and game menus:

- Xbox dashboard and numerous in-game settings (Halo, Destiny, etc.)
- Nintendo Switch system and game option menus
- Steam Deck / Big Picture horizontal tiles and option pickers
- Countless game settings screens that use horizontal option rollers or steppers for discrete choices

The pattern keeps things compact and versatile — a dropdown/select and a slider had a baby, with a strong game-menu feel.

## License

MIT © Derek Castelli
