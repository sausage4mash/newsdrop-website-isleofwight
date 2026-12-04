(() => {
  'use strict';
  const button = document.getElementById('crossword-load');
  const privacy = document.getElementById('crossword-privacy');
  const player = document.getElementById('crossword-player');
  privacy.hidden = button.hidden = false;
  button.addEventListener('click', () => {
    if (!player.hidden) {
      player.replaceChildren();
      player.hidden = true;
      button.textContent = 'Load crossword';
      button.setAttribute('aria-expanded', 'false');
      return;
    }
    const frame = document.createElement('iframe');
    frame.src = 'https://chaosword.com/embed';
    frame.title = 'Chaosword daily crossword';
    frame.allow = 'clipboard-write';
    player.append(frame);
    player.hidden = false;
    button.textContent = 'Close crossword';
    button.setAttribute('aria-expanded', 'true');
  });
})();
