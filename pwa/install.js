(() => {
  'use strict';
  const base = new URL('../', document.currentScript.src);
  const panel = document.querySelector('[data-app-install]');
  let promptEvent = null, installed = false;
  const displayMode = window.matchMedia('(display-mode: standalone)');
  const standalone = () => displayMode.matches || navigator.standalone === true;
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const secure = window.isSecureContext && /^https?:$/.test(location.protocol);
  const button = panel?.querySelector('[data-install-button]');
  const help = panel?.querySelector('[data-install-help]');
  const instructions = panel?.querySelector('[data-install-instructions]');
  const status = panel?.querySelector('[data-install-status]');
  if (instructions) instructions.textContent = !secure
    ? 'Öffne die Spielewelt über eine sichere HTTPS-Verbindung, um sie zu installieren.'
    : ios
      ? 'Öffne diese Seite in Safari. Tippe auf „Teilen“ und dann auf „Zum Home-Bildschirm“. Bestätige mit „Hinzufügen“. Falls angeboten, aktiviere „Als Web-App öffnen“.'
      : 'Öffne das Browsermenü und wähle „App installieren“, „Zum Startbildschirm hinzufügen“ oder in Safari „Zum Dock hinzufügen“. Fehlt diese Option, verwende einen Browser mit App-Installation wie Chrome, Edge oder Safari.';
  function update() {
    if (!panel) return;
    panel.hidden = standalone();
    button.hidden = installed || standalone();
    button.disabled = false;
    button.textContent = promptEvent ? 'App installieren' : 'Installieren – so geht’s';
    help.hidden = installed;
  }
  window.addEventListener('beforeinstallprompt', event => {
    // On game pages without our button, leave the browser's own install UI intact.
    if (!panel || standalone()) return;
    event.preventDefault(); promptEvent = event; update();
  });
  window.addEventListener('appinstalled', () => {
    installed = true; promptEvent = null;
    if (status) status.textContent = 'Die Spielewelt wurde installiert. Du findest sie jetzt bei deinen Apps.';
    update();
  });
  displayMode.addEventListener?.('change', update);
  button?.addEventListener('click', async () => {
    if (!promptEvent) { help.open = true; help.querySelector('summary').focus(); return; }
    const event = promptEvent; promptEvent = null; button.disabled = true;
    try {
      await event.prompt();
      const choice = await event.userChoice;
      if (!installed) status.textContent = choice.outcome === 'accepted'
        ? 'Installation angefragt. Bestätige gegebenenfalls noch die Meldung deines Browsers.'
        : 'Installation abgebrochen. Du kannst weiterhin direkt im Browser spielen.';
    } catch {
      status.textContent = 'Bitte installiere die Spielewelt über das Browsermenü.';
      help.open = true;
    } finally { update(); }
  });
  update();
  if (secure && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register(new URL('sw.js', base).href, { scope: base.pathname, updateViaCache: 'none' }).catch(() => {
      // A blocked service worker must never stop games or the manual install help.
    });
  }
})();
