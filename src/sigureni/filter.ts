document.addEventListener('click', ({ target }) => {
  if (!(target instanceof Element)) return;
  const pressed = target.closest<HTMLButtonElement>('.sig-filter button');
  const filter = pressed?.closest('.sig-filter');
  const list = document.getElementById(
    filter?.getAttribute('aria-controls') ?? '',
  );
  if (!pressed || !filter || !list) return;

  for (const button of filter.querySelectorAll('button')) {
    button.setAttribute('aria-pressed', String(button === pressed));
  }
  for (const item of list.querySelectorAll<HTMLElement>('[data-kind]')) {
    item.hidden = pressed.value !== '' && item.dataset.kind !== pressed.value;
  }
});
