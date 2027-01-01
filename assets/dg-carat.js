// Diameter of a well-cut round brilliant grows with the cube root of its weight: about 6.5 mm at 1 ct.
if (!customElements.get('dg-carat')) {
  customElements.define('dg-carat', class extends HTMLElement {
    connectedCallback() {
      this.input = this.querySelector('input');
      this.update = this.update.bind(this);
      this.input.addEventListener('input', this.update);
      this.update(); // browsers restore slider positions on back navigation
    }
    disconnectedCallback() { this.input.removeEventListener('input', this.update); }
    update() {
      const ct = Number(this.input.value);
      const mm = (6.5 * Math.cbrt(ct)).toFixed(1);
      this.querySelector('[data-ct]').textContent = `${ct.toFixed(2)} ct`;
      this.querySelector('[data-mm]').textContent = `about ${mm} mm across`;
      this.closest('.dg-carat').querySelector('.dg-scale').style.setProperty('--mm', mm);
    }
  });
}
