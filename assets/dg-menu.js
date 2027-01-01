// Close open header menus on Escape, on an outside click, or when another one opens.
if (!window.dgMenu) {
  window.dgMenu = true;
  const close = (keep) => document.querySelectorAll('.dg-drop[open], .dg-menu[open]').forEach((d) => { if (d !== keep) d.open = false; });
  document.addEventListener('click', (e) => close(e.target.closest('.dg-drop, .dg-menu')));
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const open = document.querySelector('.dg-drop[open], .dg-menu[open]');
    close();
    open?.querySelector('summary').focus();
  });
}
