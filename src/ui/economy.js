import { initRegion } from './region.js';
import { initBusinesses } from './business.js';
import { unitEnergy, productionLimit, generationRate, economy, goods, quote, trade, importEnergy, powerCapacity } from '../town/economy.js';
import { world } from '../town/world.js';
import { persistRoster } from '../town/robots.js';

const number = (n) => n.toLocaleString('en-US');
const kWh = (n) => n.toFixed(1) + ' kWh';
const time = (seconds) => Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');

export function initEconomy(api, getConfig, closeDialogs, openRobot) {
  const panel = document.getElementById('economy-panel');
  const el = (id) => document.getElementById('ec-' + id);
  const write = (id, value) => {
    if (el(id).textContent !== String(value)) el(id).textContent = value;
  };
  const lot = el('lot');
  const receipt = el('receipt');
  const rows = [];
  const refreshRegion = initRegion(refresh);
  const refreshBusinesses = initBusinesses(api, getConfig, closeDialogs, refresh);
  let newest;
  let lastRoutes;
  function showShipments(show) {
    el('freight').classList.toggle('hidden', !show);
    el('ledger').classList.toggle('hidden', show);
    el('transactions').setAttribute('aria-pressed', String(!show));
    el('shipments').setAttribute('aria-pressed', String(show));
    write('order', show ? 'Select a robot to manage its job' : 'Newest first');
    refresh();
  }
  el('transactions').onclick = () => showShipments(false);
  el('shipments').onclick = () => showShipments(true);

  function renderShipments() {
    if (el('freight').classList.contains('hidden')) return;
    const routes = world.robots
      .filter((r) => r.job?.delivery)
      .map((r) => {
        const job = api.robot(r.id).job;
        const stage = r.job.waiting ? 0 : job.carrying ? 1 : 2;
        return {
          id: r.id,
          name: r.name,
          stage,
          item: job.item,
          route: job.status + (job.pickup || job.charging ? ' → ' + job.destination : ''),
        };
      })
      .sort((a, b) => a.stage - b.stage);
    const key = JSON.stringify(routes);
    if (key === lastRoutes) return;
    lastRoutes = key;
    el('freight').replaceChildren(
      ...routes.map((r) => {
        const button = document.createElement('button');
        button.onclick = () => openRobot(r.id);
        for (const text of [r.name, r.item, r.route]) {
          const cell = document.createElement('span');
          cell.textContent = text;
          button.append(cell);
        }
        button.classList.toggle('warning', r.stage === 0);
        return button;
      }),
    );
    if (!routes.length) write('freight', 'No delivery jobs are active.');
  }

  function commit(error, message) {
    if (!error) persistRoster();
    receipt.textContent = error || message;
    receipt.classList.toggle('warning', !!error);
    refresh();
  }

  for (const [key, item] of Object.entries(goods)) {
    const row = document.createElement('div');
    row.className = 'ec-row';
    row.dataset.good = key;
    row.innerHTML = `<div><b>${item.label}</b><small>${item.depot}</small></div>
      <div><span></span><progress max="${item.capacity}" aria-label="${item.label} stock"></progress></div>
      <button data-side="buy"></button><button data-side="sell"></button>`;
    const buttons = row.querySelectorAll('button');
    for (const button of buttons)
      button.onclick = () => {
        const side = button.dataset.side;
        const units = Number(lot.value);
        const price = Number(button.dataset.price);
        const error = trade(key, side, units, price);
        commit(
          error,
          (side === 'buy' ? 'Bought ' : 'Sold ') +
            units +
            ' × ' +
            item.label +
            ' for ' +
            units * price +
            ' credits.',
        );
      };
    el('goods').append(row);
    rows.push({ key, item, buttons, bar: row.querySelector('progress'), count: row.querySelector('span') });
  }

  function refresh() {
    const jobs = world.robots.map((r) => r.job).filter(Boolean);
    const waiting = jobs.filter((job) => job.waiting).length;
    write('clock', api.interiorRoom() ? 'Paused indoors' : 'Live · ' + time(economy.elapsed));
    write('balance', number(economy.credits) + ' cr');
    write('flow', '+' + number(economy.earned) + ' earned · −' + number(economy.spent) + ' spent');
    write('delivered', number(economy.delivered));
    write(
      'transit',
      jobs.filter((job) => job.cargo).length + ' in transit · ' + waiting + ' waiting for stock',
    );
    el('transit').classList.toggle('warning', waiting > 0);
    write('power', kWh(economy.power));
    write(
      'load',
      jobs.filter((job) => job.charging).length + ' charging · ' + powerCapacity + ' kWh capacity',
    );
    el('meter').max = powerCapacity;
    el('meter').value = economy.power;
    write('gen', kWh(economy.generated));
    write('charging', kWh(economy.charging));
    write('generation-rate', 'Generates up to ' + generationRate() + ' kWh per minute.');
    write('output-rate', 'Every 10 seconds · up to ' + productionLimit(economy, 'supplies') +
      ' supplies, ' + productionLimit(economy, 'parts') + ' machine parts and 1 kit at ' +
      unitEnergy(economy) + ' kWh each. Charging reserve · 10 kWh.');
    write('production', kWh(economy.production));
    el('auto').checked = economy.productionEnabled;
    for (const { key, item, buttons, bar, count } of rows) {
      bar.value = economy.stock[key];
      count.textContent = bar.value + ' / ' + item.capacity;
      count.classList.toggle('warning', bar.value < 5);
      for (const button of buttons) {
        const side = button.dataset.side;
        const price = quote(key, side);
        button.dataset.price = price;
        const label = (side === 'buy' ? 'Buy ' : 'Sell ') + Number(lot.value) * price;
        if (button.textContent !== label) button.textContent = label;
        button.setAttribute('aria-label', label + ' cr · ' + lot.value + ' × ' + item.label);
      }
    }
    refreshBusinesses();
    refreshRegion();
    renderShipments();
    if (newest === economy.ledger[0] && el('ledger').childElementCount) return;
    newest = economy.ledger[0];
    const entries = economy.ledger.map((entry) => {
      const li = document.createElement('li');
      const stamp = document.createElement('time');
      stamp.textContent = time(entry.time);
      const text = document.createElement('span');
      text.textContent = entry.label;
      const amount = document.createElement('b');
      amount.className = entry.amount > 0 ? 'income' : 'expense';
      amount.textContent = (entry.amount > 0 ? '+' : '') + number(entry.amount) + ' cr';
      li.append(stamp, text, amount);
      return li;
    });
    if (!entries.length) {
      const empty = document.createElement('li');
      empty.textContent = 'Completed jobs and trades will appear here.';
      entries.push(empty);
    }
    el('ledger').replaceChildren(...entries);
  }

  lot.onchange = refresh;
  el('auto').onchange = (event) => {
    economy.productionEnabled = event.target.checked;
    commit(
      null,
      economy.productionEnabled ? 'Production enabled.' : 'Production paused. Charging continues.',
    );
  };
  el('refill').onclick = () => commit(importEnergy(), 'Imported 10 kWh for 25 credits.');
  setInterval(() => {
    if (!panel.classList.contains('hidden')) refresh();
  }, 500);
  return refresh;
}
