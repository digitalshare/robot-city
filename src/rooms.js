import { sites, missionError } from './room-sites.js';
import { openSession, closeSession, receive, syncSites } from './room-controls.js';
import { goods } from './town/goods.js';
import { plans } from './town/plans.js';

const el = id => document.getElementById(id);
const text = (id, value) => el(id).textContent = value;
const form = document.querySelector('form');
let socket, city, lastLedger;
const sessionKey = 'robotCity.room.v1';
function rememberSession(value) {
  try {
    if (value) sessionStorage.setItem(sessionKey, JSON.stringify(value));
    else sessionStorage.removeItem(sessionKey);
  } catch { /* Rejoining by code also works when storage is blocked. */ }
}
const orders = {}, projects = {};

function send(action) {
  if (socket?.readyState !== WebSocket.OPEN) return;
  text('feedback', '');
  text('crew-feedback', '');
  socket.send(JSON.stringify({ ...action, revision: city?.revision }));
}

function row(parent, title) {
  const node = document.createElement('div');
  node.className = 'order';
  const info = document.createElement('div');
  const detail = document.createElement('span');
  info.append(title, detail);
  node.append(info);
  el(parent).append(node);
  return { node, detail };
}

for (const [key, item] of Object.entries(goods)) {
  const order = orders[key] = row('market', item.label);
  for (const side of ['buy', 'sell']) {
    const button = document.createElement('button');
    button.id = side + '-' + key;
    order[side] = button;
    order.node.append(button);
  }
}
for (const key of ['grid', 'factory']) {
  const plan = plans[key];
  const project = projects[key] = row('works', plan.name);
  project.detail.textContent = plan.benefit + ' ' + plan.supplies + ' supplies · ' + plan.parts + ' parts · ' + plan.duration + 's';
  const button = project.button = document.createElement('button');
  button.id = 'fund-' + key;
  button.onclick = () => send({ type: 'build', key });
  project.node.append(button);
}

let me, playerName;
const missions = sites.map(site => {
  const { node, detail } = row('missions', site.name);
  const status = document.createElement('span');
  detail.after(status);
  const button = document.createElement('button');
  button.id = 'work-' + site.id;
  button.onclick = () => send({ type: 'mission', key: site.id });
  node.append(button);
  return { site, detail, status, button };
});
el('role').onchange = () => send({ type: 'role', role: el('role').value });

function renderMissions(player) {
  me = player;
  for (const { site, detail, status, button } of missions) {
    const job = city.sites?.[site.id];
    const error = missionError(city, site, el('role').value, playerName, me);
    const distance = me ? Math.ceil(Math.hypot(me.x - site.pos[0], me.z - site.pos[1])) + ' m · ' : '';
    detail.textContent = distance + site.benefit;
    status.textContent = !job ? '0/2 · Deliver ' + site.supplies + ' supplies and ' + site.parts + ' parts'
      : !job.engineer ? '1/2 · Delivered by ' + job.dispatcher + ' · Ready for assembly'
      : '2/2 · Opened by ' + job.dispatcher + ' and ' + job.engineer;
    button.disabled = !!error;
    button.textContent = error || (job ? 'Assemble' : 'Deliver materials');
  }
}

function render() {
  text('credits', city.credits + ' cr');
  text('power', city.power.toFixed(1) + ' kWh');
  text('rate', (city.upgrades.includes('grid') ? 24 : 15) + ' kWh/min');
  text('time', city.elapsed + 's elapsed');
  text('prices', 'Prices in credits · refresh in ' + (30 - city.elapsed % 30) + 's');
  text('production', city.productionEnabled ? 'Pause production' : 'Start production');
  el('energy').disabled = city.power > 110 || city.credits < 25;
  const quantity = Number(el('quantity').value);
  for (const [key, item] of Object.entries(goods)) {
    const order = orders[key], stock = city.stock[key];
    order.detail.textContent = stock + ' / ' + item.capacity;
    for (const side of ['buy', 'sell']) {
      const price = item[side] + city.prices[key], buying = side === 'buy';
      order[side].textContent = (buying ? 'Buy ' : 'Sell ') + quantity * price;
      order[side].disabled = buying ? stock + quantity > item.capacity || city.credits < quantity * price : stock < quantity;
      order[side].onclick = () => send({ type: 'trade', side, key, price, quantity });
    }
  }
  for (const [key, { button }] of Object.entries(projects)) {
    const built = city.upgrades.includes(key);
    button.disabled = built || !!city.project;
    button.textContent = built ? 'Complete' : city.project?.key === key ?
      city.project.due - city.elapsed + 's left' : 'Fund · ' + plans[key].credits + ' cr';
  }
  const ledger = JSON.stringify(city.ledger);
  if (ledger === lastLedger) return;
  lastLedger = ledger;
  el('log').replaceChildren(...city.ledger.map(entry => {
    const li = document.createElement('li'), by = document.createElement('span');
    by.textContent = entry.time + 's · ' + (entry.actor || 'City');
    li.append(by, entry.label + (entry.amount ? ' · ' + entry.amount + ' cr' : ''));
    return li;
  }));
  if (!city.ledger.length) text('log', 'No transactions yet.');
}

el('quantity').onchange = render;
el('production').onclick = () => send({ type: 'production', enabled: !city.productionEnabled });
el('energy').onclick = () => send({ type: 'power' });
el('copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText(el('invite').textContent);
    text('feedback', 'Room code copied.');
  } catch { text('feedback', 'Select the room code above and copy it manually.'); }
};
el('code').oninput = () => text('enter', el('code').value.trim() ? 'Join city' : 'Create city');
el('leave').onclick = () => {
  rememberSession(null);
  socket.close(1000);
};

form.onsubmit = event => {
  event.preventDefault();
  if (socket) return;
  const code = el('code').value.trim().toUpperCase();
  const name = el('name').value.trim();
  el('enter').disabled = true;
  text('feedback', '');
  text('crew-feedback', '');
  text('connection', 'Connecting…');
  const url = new URL('/__rooms', location.href);
  url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
  socket = new WebSocket(url);
  socket.onopen = () => send({ type: code ? 'join' : 'create', code, name });
  socket.onmessage = event => {
    const msg = JSON.parse(event.data);
    if (msg.error) {
      text('feedback', msg.error);
      if (city) text('crew-feedback', msg.error);
      if (!city) socket.close(1000);
      return;
    }
    if (msg.type) return receive(msg);
    if (!city) {
      rememberSession({ name, code: msg.code });
      playerName = name;
      openSession(name, msg.seed, action => {
        if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(action));
      }, renderMissions);
    }
    city = msg.city;
    syncSites(city.sites);
    el('role').value = msg.roles[name];
    renderMissions(me);
    el('lobby').hidden = true;
    el('room').hidden = false;
    el('code').value = msg.code;
    el('code').oninput();
    text('connection', 'Connected as ' + name);
    text('invite', msg.code);
    text('players', msg.players.length + ' online · ' + msg.players.map(n => n + ' (' + msg.roles[n] + ')').join(', '));
    render();
  };
  socket.onclose = event => {
    closeSession();
    if (!city) rememberSession(null);
    socket = city = null;
    el('room').hidden = true;
    el('lobby').hidden = false;
    el('enter').disabled = false;
    text('connection', 'Disconnected');
    if (event.code !== 1000) text('feedback', 'Connection lost. Rejoin to check the last saved transaction.');
  };
};

try {
  const saved = JSON.parse(sessionStorage.getItem(sessionKey));
  if (saved?.code && saved.name) {
    el('name').value = saved.name;
    el('code').value = saved.code;
    el('code').oninput();
    form.requestSubmit();
  }
} catch { /* Start in the lobby. */ }
