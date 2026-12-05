/**
 * Slide Select
 * A compact hybrid selector inspired by game menus: a sentence of words, each a drum of choices
 * you roll in place. It shows the current choice and peeks at its neighbors.
 *
 * Created by Derek Castelli — https://heyderekj.com/slideselect
 *
 * Importing this module defines `<slide-select>`. To define it under another name, import
 * `SlideSelectElement` from `@heyderekj/slide-select/element` and call `customElements.define` yourself.
 */
import { SlideSelectElement } from './slide-select.js';

export { SlideSelectElement };
export type { Choice, How, SlideSelectDetail, SlideSelectPeekDetail } from './slide-select.js';

if (typeof customElements !== 'undefined' && !customElements.get('slide-select')) {
  customElements.define('slide-select', SlideSelectElement);
}
