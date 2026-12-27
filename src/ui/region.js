import { economy, record } from '../town/economy.js';
import { transitTime, cargo, partners, lotSize, onHand, negotiate, offer, send } from '../town/region.js';
import { persistRoster } from '../town/robots.js';

const el = id => document.getElementById('rg-' + id);
const label = key => cargo[key].label;
const lot = key => key === 'power' ? '10 kWh' : '5 × ' + label(key);
const actions = { import: 'Import', export: 'Export', give: 'Send aid', request: 'Request aid' };
const positions = { iron: [22, 20], green: [78, 20], nexus: [50, 82] };

export function initRegion(refresh) {
  let selected = 'iron';
  const nodes = {}, buttons = {};
  const select = el('item');
  for (const key of Object.keys(cargo)) select.add(new Option(lot(key), key));
  select.value = 'parts';
  select.onchange = () => {
    el('status').textContent = '';
    refresh();
  };
  function finish(error, message) {
    if (!error) persistRoster();
    el('status').textContent = error || message;
    refresh();
  }
  for (const [id, partner] of Object.entries(partners)) {
    const [x, y] = positions[id];
    const button = document.createElement('button');
    button.style.left = x + '%';
    button.style.top = y + '%';
    button.textContent = partner.name;
    button.onclick = () => {
      selected = id;
      select.value = partner.produces[0];
      select.onchange();
    };
    const marker = document.createElement('i');
    const line = document.createElement('p');
    el('map').append(marker, button);
    el('ships').append(line);
    nodes[id] = { button, marker, line };
  }
  el('treaty').onclick = () => {
    const error = negotiate(economy, selected);
    finish(error, economy.region[selected].treaty ? 'Treaty signed. Freight costs halved.' : 'Treaty ended.');
  };
  for (const kind of Object.keys(actions)) {
    const button = document.createElement('button');
    button.id = 'rg-' + kind;
    buttons[kind] = button;
    el('orders').append(button);
  }
  return () => {
    if (document.getElementById('ec-region').classList.contains('hidden')) return;
    let balance = 0, delivered = 0;
    for (const [id, { button, marker, line }] of Object.entries(nodes)) {
      const route = economy.region[id], partner = partners[id], trip = route.trip;
      balance += route.balance;
      delivered += route.delivered;
      button.setAttribute('aria-pressed', String(id === selected));
      marker.hidden = !trip;
      line.textContent = partner.name + ' · ';
      if (!trip) {
        line.textContent += 'Ready · ' + transitTime(economy, id) + 's';
        continue;
      }
      const left = Math.max(0, trip.due - economy.elapsed);
      const fraction = ['import', 'request'].includes(trip.kind) ? left / trip.duration : 1 - left / trip.duration;
      const [x, y] = positions[id];
      marker.style.left = 50 + (x - 50) * fraction + '%';
      marker.style.top = 50 + (y - 50) * fraction + '%';
      line.textContent += actions[trip.kind] + ' ' + lot(trip.key) + ' · ' +
        (left ? Math.ceil(left) + 's' : 'Waiting for storage') + (trip.payout ? ' · +' + trip.payout + ' cr' : '');
    }
    el('total').textContent = 'Net trade ' + balance + ' cr · ' + delivered + ' delivered';
    const p = partners[selected], r = economy.region[selected], key = select.value;
    const allied = r.treaty && r.trust >= 60;
    el('name').textContent = p.name;
    el('profile').textContent = 'Produces ' + p.produces.map(label).join(' and ') + ' · Needs ' + label(p.needs);
    el('relations').textContent = (allied ? 'Ally' : r.treaty ? 'Trade partner' : 'Independent') +
      ' · Trust ' + r.trust + '/100 · Balance ' + r.balance + ' cr';
    el('treaty').disabled = r.trust < 40;
    el('treaty').textContent = r.treaty ? 'End treaty' : 'Sign treaty · 40 trust · half freight';
    el('advice').textContent = 'Ambassador · ' + (r.stock[p.needs] <= 2 ?
      'We need ' + label(p.needs) + '. Send aid for +15 trust.' : 'Our reserves are stable. Trade for +5 trust.');
    const qty = lotSize(key);
    el('stock').textContent = 'Local ' + Math.floor(onHand(economy, key)) + '/' + cargo[key].capacity +
      ' · Partner ' + r.stock[key] * qty + '/' + 12 * qty + ' · ' + r.credits + ' cr';
    const reasons = [];
    for (const [kind, button] of Object.entries(buttons)) {
      const order = offer(economy, selected, key, kind);
      button.disabled = !!order.error;
      button.title = order.error;
      button.textContent = actions[kind] + (kind === 'request' ? ' · −10 trust' :
        kind === 'export' ? ' · +' + order.payout + ' cr less ' + order.fee + ' cr freight' :
        ' · ' + order.debit + ' cr');
      button.onclick = () => finish(send(economy, record, selected, key, kind, order), 'Shipment dispatched.');
      if (order.error && !r.trip) reasons.push(actions[kind] + ' · ' + order.error);
    }
    el('terms').textContent = r.trip ? 'Route occupied until delivery.' :
      ['Freight ' + offer(economy, selected, key, 'import').fee + ' cr included in import price.', ...reasons].join('\n');
  };
}
