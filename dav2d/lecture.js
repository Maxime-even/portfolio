(() => {
  const film = document.getElementById('concert');
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  function respectMotion() {
    if (motion.matches) {
      film.autoplay = false;
      film.pause();
    }
  }
  respectMotion();
  motion.addEventListener?.('change', respectMotion);

  const figure = document.querySelector('.motion');
  const modes = figure.querySelector('.modes');
  const slider = figure.querySelector('input');
  const status = figure.querySelector('[role=status]');
  const descriptions = {
    image: 'Image en niveaux de gris du concert, avec les musiciens au premier plan.',
    blocs: 'L’image est découpée en 16 colonnes et 9 lignes de blocs carrés.',
    vecteurs: 'Les flèches indiquent la position du bloc de référence dans l’image précédente. Un point indique un déplacement nul.',
    difference: 'La différence avant compensation fait ressortir les contours de la salle et des musiciens.',
    residu: 'Après compensation, l’essentiel du décor est sombre. Des écarts persistent au niveau des musiciens.',
    comparer: status.textContent
  };
  function choose(mode) {
    figure.dataset.view = mode;
    modes.querySelectorAll('button').forEach(button => {
      button.setAttribute('aria-pressed', String(mode === button.dataset.mode));
    });
    slider.hidden = mode !== 'comparer';
    status.textContent = descriptions[mode];
  }
  function position() {
    figure.style.setProperty('--pos', slider.value + '%');
    const labels = figure.querySelectorAll('.split span');
    const width = figure.clientWidth;
    labels[0].hidden = width * slider.value / 100 < 105;
    labels[1].hidden = width * (100 - slider.value) / 100 < 85;
    slider.setAttribute('aria-valuetext', slider.value + ' % de différence, ' + (100 - slider.value) + ' % de résidu');
  }
  slider.addEventListener('input', position);
  window.addEventListener('resize', position);
  modes.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (button) choose(button.dataset.mode);
  });
  position();
  choose(figure.dataset.view);
  modes.hidden = false;
})();
