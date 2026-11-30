# Slide Select

Slide Select is a compact hybrid selector inspired by game UI.

**Created by [Derek Castelli](https://heyderekj.com)**

> ⚠️ Early scaffold. Still being fine-tuned inside [Koati](https://github.com/heyderekj/koati). Not ready for production use yet.

## Status

- [x] Named the pattern **Slide Select**
- [x] Private repo created
- [ ] Port the real implementation from Koati
- [ ] Keyboard + touch scrubbing
- [ ] `input` / `change` events
- [ ] Styling API (CSS variables / parts)
- [ ] Showcase page at [heyderekj.com/slideselect](https://heyderekj.com/slideselect)
- [ ] Public npm release (`@heyderekj/slide-select`)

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
