if (!customElements.get('dg-product')) {
  customElements.define('dg-product', class extends HTMLElement {
    connectedCallback() {
      this.variants = JSON.parse(this.querySelector('[data-variants]').textContent);
      this.addEventListener('change', (e) => { if (e.target.matches('[data-option]')) this.pick(); });
      this.addEventListener('click', (e) => {
        const button = e.target.closest('[data-full]');
        if (button) this.show(button.dataset.full, button.dataset.alt);
      });
    }
    pick() {
      const chosen = [...this.querySelectorAll('[data-option]:checked')].map((i) => i.value);
      const v = this.variants.find((x) => x.options.every((o, i) => o === chosen[i]));
      const add = this.querySelector('.dg-add');
      // A combination the store does not sell must not leave the previous variant buyable.
      add.disabled = !v?.available;
      add.textContent = v ? (v.available ? 'Add to bag' : 'Sold out') : 'Not available';
      if (!v) return;
      this.querySelector('input[name="id"]').value = v.id;
      this.querySelector('[data-price]').textContent = v.price;
      if (v.image) this.show(v.image, v.alt);
      this.dispatchEvent(new CustomEvent('dg:variant', { bubbles: true, detail: v }));
      if (location.pathname.includes('/products/')) {
        const url = new URL(location.href);
        url.searchParams.set('variant', v.id);
        history.replaceState(history.state, '', url);
      }
    }
    show(src, alt) {
      const img = this.querySelector('[data-main] img');
      if (!img) return;
      img.removeAttribute('srcset');
      img.src = src;
      img.alt = alt || '';
      this.querySelectorAll('[data-full]').forEach((b) => {
        if (b.dataset.full === src) b.setAttribute('aria-current', 'true');
        else b.removeAttribute('aria-current');
      });
    }
  });
  customElements.define('dg-filters', class extends HTMLElement {
    connectedCallback() { this.addEventListener('change', () => this.querySelector('form').requestSubmit()); }
  });
}
