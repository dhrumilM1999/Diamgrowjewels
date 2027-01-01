// US ring size rises by one for every 0.8128 mm of inside diameter, starting from 11.63 mm at size 0.
if (!customElements.get('dg-ring-size')) {
  customElements.define('dg-ring-size', class extends HTMLElement {
    connectedCallback() {
      this.input = this.querySelector('input');
      this.update = this.update.bind(this);
      this.input.addEventListener('input', this.update);
      this.update();
    }
    disconnectedCallback() { this.input.removeEventListener('input', this.update); }
    update() {
      const mm = Number(this.input.value);
      const size = Math.round(((mm - 11.63) / 0.8128) * 2) / 2;
      this.querySelector('[data-size]').textContent = `US ${size}`;
      this.querySelector('[data-mm]').textContent = `${mm.toFixed(1)} mm across`;
      this.querySelector('[data-ring]').style.setProperty('--mm', mm);
    }
  });
}
