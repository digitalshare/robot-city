import { routes, voyage } from './room-freight.js';
import { watchShip } from './room-controls.js';
import { goods } from './town/goods.js';

const el = id => document.getElementById(id);
function node(tag, text) {
  const item = document.createElement(tag);
  if (text) item.textContent = text;
  return item;
}

function partnerCard(link, id, send) {
  const { peer, status, order } = link;
  const card = node('div');
  card.className = 'partner';
  const heading = node('div');
  heading.className = 'row';
  heading.append(node('strong', peer));
  card.append(heading);
  const act = (action, terms) => send({ type: 'exchange', peer, action, ...terms });
  function button(parent, label, action) {
    const control = node('button', label);
    control.onclick = () => act(action);
    parent.append(control);
    return control;
  }
  if (status !== 'active') {
    heading.append(node('span', status === 'sent' ? 'Awaiting approval' : 'Partnership invitation'));
    if (status === 'received') button(heading, 'Sign agreement', 'sign').className = 'primary';
    button(heading, status === 'received' ? 'Decline' : 'Withdraw', 'end');
    return card;
  }
  heading.append(node('span', 'Agreement active'));
  if (link.contract) {
    const c = link.contract;
    const role = c.from === id ? 'Export' : 'Import';
    const route = routes.find(r => r.key === c.route);
    card.append(node('p', role + ' contract · ' + route.name + ' · ' + c.remaining + ' of ' + c.loads +
      ' loads left · ' + c.quantity + ' × ' + goods[c.key].label + ' for ' + c.total + ' cr per load'));
    button(card, 'Cancel future loads', 'cancelContract');
    if (!link.shipment) return card;
  }
  if (link.shipment) {
    const ship = link.shipment;
    const route = routes.find(r => r.key === ship.route);
    const direction = ship.incoming ? 'Inbound' : 'Outbound';
    const watch = node('button', 'Track ship in 3D');
    watch.onclick = () => watchShip(ship.id);
    const progress = node('progress');
    progress.max = 1;
    progress.setAttribute('aria-label', 'Voyage progress');
    const status = node('strong');
    status.className = 'voyage';
    card.append(node('p', direction + ' · ' + route.name + ' · ' + ship.quantity + ' × ' +
      goods[ship.key].label + ' · ' + ship.total + ' cr paid'), progress, status, watch);
    return card;
  }
  if (order) {
    const incoming = order.from !== id;
    const aid = order.kind === 'aid';
    const terms = aid ? order.title + ' · 2 medical kits for 30 extra seconds' :
      order.quantity + ' × ' + goods[order.key].label + ' · ' + order.total + ' cr total';
    const action = aid ? 'Aid request' : incoming ? 'Import offer' : 'Export offer';
    card.append(node('p', action + ' · ' + terms));
    if (order.loads) {
      const route = routes.find(r => r.key === order.route);
      card.append(node('p', route.name + ' · Up to ' + order.loads + ' loads at the price above per load · ' +
        (order.total * order.loads) + ' cr maximum. The buyer’s saved plan triggers each shipment. The seller keeps five units.'));
    } else if (!aid) {
      const route = routes.find(r => r.key === order.route);
      card.append(node('p', route ? route.name + ' · Sails every ' + route.interval +
        's · ' + route.seconds + 's transit · Pay on acceptance' : 'Instant delivery'));
    }
    if (incoming) button(card, aid ? 'Send rescue team' : order.loads ? 'Sign supply contract' : 'Accept purchase', 'accept').className = 'primary';
    else card.append(node('span', 'Awaiting partner '));
    button(card, incoming ? 'Dismiss' : 'Withdraw', 'dismiss');
    return card;
  }
  const form = node('form');
  const item = node('select'), quantity = node('select'), total = node('input');
  for (const [key, g] of Object.entries(goods)) item.add(new Option(g.label, key));
  for (const n of [1, 5, 10]) quantity.add(new Option(n, n));
  Object.assign(total, { type: 'number', min: 1, max: 500, required: true, value: 8 });
  for (const [title, control] of [['Export', item], ['Units', quantity], ['Total credits', total]]) {
    const label = node('label', title);
    label.append(control);
    form.append(label);
  }
  const service = node('select');
  for (const r of routes) service.add(new Option(r.name + ' · every ' + r.interval + 's · ' + r.seconds + 's trip', r.key));
  service.add(new Option('Instant delivery', ''));
  const label = node('label', 'Delivery');
  label.append(service);
  const loads = node('select');
  for (const n of [1, 3, 6]) loads.add(new Option(n === 1 ? 'One sale' : n + ' loads', n));
  const repeat = node('label', 'Frequency');
  repeat.append(loads);
  const submit = node('button', 'Offer sale');
  const help = node('p');
  function terms() {
    loads.disabled = !service.value;
    if (loads.disabled) loads.value = '1';
    const recurring = loads.value !== '1';
    submit.textContent = recurring ? 'Offer contract' : 'Offer sale';
    help.textContent = recurring ? 'Units and price apply to each load. Orders ship when the buyer needs stock. You keep five units.' :
      'Payment and loading happen on acceptance. Shipments reserve storage until arrival.';
  }
  service.onchange = loads.onchange = terms;
  terms();
  form.append(label, repeat, submit);
  form.onsubmit = event => {
    event.preventDefault();
    act('offer', { key: item.value, quantity: Number(quantity.value), total: total.valueAsNumber, route: service.value, loads: Number(loads.value) });
  };
  card.append(form, help);
  button(card, 'Request emergency aid', 'aid').className = 'request-aid';
  button(card, 'End agreement', 'end');
  return card;
}

export function setupPartners(send) {
  let previous;
  const cards = new Map();
  el('invite-city').onsubmit = event => {
    event.preventDefault();
    send({ type: 'exchange', peer: el('peer-id').value.trim().toUpperCase(), action: 'invite' });
  };
  el('copy-id').onclick = async () => {
    try {
      await navigator.clipboard.writeText(el('trade-id').textContent);
      el('exchange-status').textContent = 'Trade ID copied.';
    } catch {
      el('exchange-status').textContent = 'Select the trade ID above to copy it.';
    }
  };
  return (city, id, now) => {
    if (previous !== id) {
      previous = id;
      cards.clear();
      el('partnerships').replaceChildren();
      el('peer-id').value = '';
      el('trade-id').textContent = id;
    }
    const links = city.links ?? [];
    for (const [peer, card] of cards) {
      if (!links.some(link => link.peer === peer)) {
        card.remove();
        cards.delete(peer);
      }
    }
    const requested = links.some(l => l.order?.kind === 'aid' && l.order.from === id && l.order.due === city.incident?.due);
    for (const link of links) {
      // Keep unfinished form edits intact during economy ticks and unrelated trades.
      const key = JSON.stringify(link);
      let card = cards.get(link.peer);
      if (card?.dataset.state !== key) {
        const next = partnerCard(link, id, send);
        next.dataset.state = key;
        if (card) card.replaceWith(next);
        else el('partnerships').append(next);
        cards.set(link.peer, next);
        card = next;
      }
      if (link.shipment) {
        const { progress, status } = voyage(link.shipment, now);
        card.querySelector('progress').value = progress;
        card.querySelector('.voyage').textContent = status;
      }
      const aid = card.querySelector('.request-aid');
      if (aid) aid.disabled = !city.incident || city.incident.aided || requested;
    }
  };
}
