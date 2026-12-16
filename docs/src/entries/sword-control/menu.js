// The standard lesson card remains the shell. Its full guide, input diagrams
// and secondary actions share one keyboard-accessible, pausing dialog.
export function arenaMenu(card, release) {
  const open = document.createElement('button');
  open.className = 'arena-options';
  open.type = 'button';
  open.setAttribute('aria-haspopup', 'dialog');
  open.innerHTML =
    '<svg width="17" height="17" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M1 4h3m4 0h9M1 9h9m4 0h3M1 14h5m4 0h7"/><path d="M4 2h4v4H4zM10 7h4v4h-4zM6 12h4v4H6z"/></svg><span></span>';
  const panel = document.createElement('dialog');
  panel.className = 'arena-settings';
  panel.setAttribute('aria-labelledby', 'arena-settings-title');
  panel.innerHTML =
    '<div class="heading"><h3 id="arena-settings-title"></h3><button type="button" class="arena-dismiss" autofocus></button></div><p></p>';
  const close = panel.querySelector('.arena-dismiss');
  function restore() {
    if (!panel.isConnected) return;
    for (const node of panel.querySelectorAll('#guide,.row,#hintLine,#filmLine')) card.append(node);
    panel.remove();
  }
  function dismiss(e) {
    if (!panel.open) return;
    panel.close();
    if (e.detail) open.blur();
  }
  open.onclick = () => {
    release();
    card.append(panel);
    panel.append(...card.querySelectorAll(':scope > :is(#guide,.row,#hintLine,#filmLine)'));
    panel.showModal();
    panel.scrollTop = 0;
  };
  close.onclick = dismiss;
  panel.onclose = () => {
    if (!panel.open) restore();
  };
  panel.onkeydown = (e) => e.stopPropagation();
  panel.onclick = (e) => {
    if (
      e.target === panel ||
      e.target.closest(
        '#resetBtn,#pauseBtn,#moreGdcBtn,[data-action=duel],[data-action=gear],[data-action=replay],[data-action=gesture]',
      )
    )
      dismiss(e);
  };
  return {
    get visible() {
      return panel.open;
    },
    mount() {
      card.append(open);
    },
    remove() {
      if (panel.open) panel.close();
      restore();
      open.remove();
      delete card.dataset.arena;
    },
    update(lang, review, setup, paused, explanation, arcade) {
      if (!open.isConnected) return;
      card.dataset.arena = setup ? 'setup' : review ? 'review' : 'play';
      const t = (pl, en) => (lang === 'pl' ? pl : en);
      const note = card.querySelector('#entryNote');
      const touch = matchMedia('(pointer:coarse)').matches;
      panel.querySelector('p').textContent = touch
        ? t(
            'Lewy kciuk porusza postacią. Prawym przeciągaj po arenie lub stukaj w trybie Arcade.',
            'Move with your left thumb. Drag with your right, or tap in Arcade.',
          )
        : note.textContent;
      note.textContent =
        review || setup
          ? explanation
          : arcade
            ? t(
                'Kliknij lub stuknij na wybranej wysokości. Rycerz sam wykona zamach.',
                'Click or tap to choose the height of your attack. The warrior handles the swing.',
              )
            : t(
                'Poruszaj rycerzem i prowadź jego rękę niezależnie. Na siłę zamachu wpływa też obrót całego ciała.',
                'Move the knight and guide his arm independently. Turning your whole body adds power to the swing.',
              );
      const label = matchMedia('(max-width:780px)').matches
        ? t('Sterowanie', 'Controls')
        : t('Sterowanie i lekcja', 'Controls and lesson');
      open.querySelector('span').textContent = paused ? t('Pauza', 'Paused') : label;
      panel.querySelector('h3').textContent = t('Sterowanie i lekcja', 'Controls and lesson');
      close.textContent = t('Zamknij', 'Close');
      open.hidden = !!(setup || review) && !paused;
    },
  };
}
