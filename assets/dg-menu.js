// Header menus: open on hover with a mouse or on click, close on Escape, on an outside click, or when another one opens.
if (!window.dgMenu) {
  window.dgMenu = true;
  const mouse = matchMedia('(hover:hover) and (pointer:fine)');
  let timer, opened = 0;
  const close = (keep) => document.querySelectorAll('.dg-drop[open], .dg-menu[open]').forEach((d) => { if (d !== keep) d.open = false; });
  document.addEventListener('click', (e) => {
    const menu = e.target.closest('.dg-drop, .dg-menu'); close(menu);
    // Hover has just opened this menu, so the same click must not close it again.
    if (menu?.matches('.dg-drop') && e.target.closest('summary') && performance.now() - opened < 500) e.preventDefault();
  });
  document.addEventListener('mouseover', (e) => {
    if (!mouse.matches) return;
    const drop = e.target.closest?.('.dg-drop'); clearTimeout(timer);
    if (drop?.open) return;
    timer = setTimeout(() => { if (drop) { close(drop); drop.open = true; opened = performance.now(); } else close(document.querySelector('.dg-menu[open]')); }, drop ? 120 : 260);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const open = document.querySelector('.dg-drop[open], .dg-menu[open]');
    close();
    open?.querySelector('summary').focus();
  });
}
