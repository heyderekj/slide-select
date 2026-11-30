/**
 * Slide Select
 * A compact hybrid selector inspired by game menus.
 * Shows the current choice, peeks at neighbors, and lets you roll through options in place.
 *
 * Created by Derek Castelli — https://heyderekj.com
 *
 * Status: Early scaffold. Still being fine-tuned in Koati.
 */

export interface SlideSelectOption {
  value: string;
  label: string;
}

export class SlideSelect extends HTMLElement {
  static get observedAttributes() {
    return ['value', 'label'];
  }

  private _options: SlideSelectOption[] = [];
  private _value: string | null = null;

  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
  }

  connectedCallback() {
    this.render();
  }

  attributeChangedCallback(name: string, _oldValue: string | null, newValue: string | null) {
    if (name === 'value') {
      this._value = newValue;
      this.render();
    }
  }

  set options(opts: SlideSelectOption[]) {
    this._options = opts;
    this.render();
  }

  get options(): SlideSelectOption[] {
    return this._options;
  }

  set value(val: string | null) {
    this._value = val;
    if (val !== null) {
      this.setAttribute('value', val);
    } else {
      this.removeAttribute('value');
    }
  }

  get value(): string | null {
    return this._value;
  }

  private render() {
    if (!this.shadowRoot) return;

    const current = this._options.find(o => o.value === this._value);
    const label = current?.label ?? this.getAttribute('label') ?? 'Select';

    this.shadowRoot.innerHTML = `
      <style>
        :host {
          display: inline-flex;
          align-items: center;
          gap: 0.25rem;
          font: inherit;
          cursor: pointer;
          user-select: none;
          border-radius: 9999px;
          background: var(--slide-select-bg, #1a1a1a);
          color: var(--slide-select-fg, #fff);
          padding: 0.25rem 0.75rem;
        }
        .label {
          font-weight: 500;
        }
        /* TODO: sliding highlight, peek neighbors, touch/keyboard handling */
      </style>
      <span class="label">${label}</span>
    `;
  }

  // TODO: implement swipe/flick, keyboard, neighbor peeks, events (input + change)
}

customElements.define('slide-select', SlideSelect);

declare global {
  interface HTMLElementTagNameMap {
    'slide-select': SlideSelect;
  }
}
