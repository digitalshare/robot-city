import { management, cityScores, facilities, advice, maintain, maintenanceBlocker } from '../town/management.js';
import { economy } from '../town/economy.js';
import { persistRoster } from '../town/robots.js';

export function initDashboard(el) {
  const labels = { health: 'Infrastructure', resilience: 'Resilience', happiness: 'Happiness', prosperity: 'Prosperity' };
  const rows = {};
  for (const [key, label] of Object.entries(labels)) {
    const row = document.createElement('div');
    row.innerHTML = '<b></b><progress max="100"></progress><strong></strong>';
    row.firstChild.textContent = label;
    row.children[1].setAttribute('aria-label', label);
    rows[key] = row;
    el('scores').append(row);
  }
  const buttons = {};
  for (const site of Object.keys(facilities)) {
    const button = document.createElement('button');
    button.onclick = () => {
      if (maintain(site)) persistRoster();
      refresh();
    };
    buttons[site] = button;
    el('facilities').append(button);
  }
  for (const key of ['hazards', 'maintenance', 'dispatch']) {
    const input = el(key === 'dispatch' ? 'dispatch-auto' : key);
    input.checked = management[key];
    input.onchange = () => {
      management[key] = input.checked;
      persistRoster();
      refresh();
    };
  }
  let lastRound, lastEvent;
  function refresh() {
    if (el('dashboard').classList.contains('hidden')) return;
    for (const [key, value] of Object.entries(cityScores())) {
      rows[key].children[1].value = value;
      rows[key].lastChild.textContent = value;
    }
    el('advice').textContent = advice();
    el('stock').textContent = economy.stock.parts + ' parts · ' + economy.power.toFixed(1) + ' kWh stored';
    for (const [site, button] of Object.entries(buttons)) {
      const reason = maintenanceBlocker(site);
      button.disabled = !!reason;
      const value = economy.incident?.site === site ? 0 : management.condition[site];
      button.textContent = facilities[site] + ' · ' + value + '% · ' + (reason || 'Service');
    }
    if (management.history[0] !== lastRound) {
      lastRound = management.history[0];
      el('history').replaceChildren(...management.history.map(entry => {
        const row = document.createElement('tr');
        for (const key of ['round', ...Object.keys(labels)]) row.insertCell().textContent = entry[key];
        return row;
      }));
    }
    if (management.events[0] !== lastEvent) {
      lastEvent = management.events[0];
      el('events').replaceChildren(...management.events.map(message => {
        const item = document.createElement('li');
        item.textContent = message;
        return item;
      }));
    }
  }
  return refresh;
}
