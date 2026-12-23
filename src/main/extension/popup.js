'use strict';
const statusElement = document.querySelector('#status');
document.querySelector('#version').textContent = `Wersja ${browser.runtime.getManifest().version}`;
let busy = false;
async function send(message) {
  if (busy) return;
  busy = true;
  const buttons = document.querySelectorAll('button');
  buttons.forEach(button => { button.disabled = true; });
  try {
    const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
    if (!tab || !tab.url || new URL(tab.url).origin !== 'https://playnow.pl') {
      throw new Error('Otwórz kartę playnow.pl i uruchom program.');
    }
    let response;
    try {
      response = await browser.tabs.sendMessage(tab.id, { type: 'PLAYNOW_CONTROL', ...message }, { frameId: 0 });
    } catch {
      throw new Error('Odśwież kartę PLAY NOW po włączeniu dodatku. Sprawdź jego dostęp do playnow.pl.');
    }
    if (!response) throw new Error('Odtwarzacz nie odpowiedział. Odśwież kartę PLAY NOW.');
    statusElement.textContent = response.text;
    statusElement.dataset.error = String(!response.ok);
  } catch (error) {
    statusElement.textContent = error.message;
    statusElement.dataset.error = 'true';
  } finally {
    busy = false;
    buttons.forEach(button => { button.disabled = false; });
  }
}
document.querySelectorAll('[data-seconds]').forEach(button => {
  button.addEventListener('click', () => { void send({ action: 'seek', seconds: Number(button.dataset.seconds) }); });
});
document.querySelectorAll('[data-rate]').forEach(button => {
  button.addEventListener('click', () => { void send({ action: 'speed', rate: Number(button.dataset.rate) }); });
});
document.querySelector('#toggle').addEventListener('click', () => { void send({ action: 'toggle' }); });
document.querySelector('#custom').addEventListener('submit', event => {
  event.preventDefault();
  const amount = document.querySelector('#seconds').valueAsNumber;
  const direction = Number(event.submitter?.value || 1);
  if (!Number.isInteger(amount) || amount < 1 || amount > 900) {
    statusElement.textContent = 'Wpisz liczbę całkowitą od 1 do 900.';
    statusElement.dataset.error = 'true';
    return;
  }
  void send({ action: 'seek', seconds: amount * direction });
});
// Firefox treats MV3 host permissions as optional. Without them the content scripts start only after a click on the icon.
const access = { origins: browser.runtime.getManifest().host_permissions };
const accessElement = document.querySelector('#access');
document.querySelector('#grant').addEventListener('click', async () => {
  // Must be called directly in the click handler; Firefox rejects requests without a user action.
  if (!await browser.permissions.request(access)) return;
  accessElement.hidden = true;
  statusElement.textContent = 'Dostęp włączony. Odśwież kartę PLAY NOW.';
  statusElement.dataset.error = 'false';
});
void browser.permissions.contains(access).then(granted => { accessElement.hidden = granted; });
void send({ action: 'status' });
