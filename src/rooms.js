import { setupSafety } from './room-safety-panel.js';
import { setupHealthcare } from './room-health-panel.js';
import { sick } from './room-health.js';
import { setupEducation } from './room-education-panel.js';
import { setupTourism } from './room-tourism-panel.js';
import { setupEvents } from './room-event-panel.js';
import { setupRides } from './room-ride-panel.js';
import { setupTransit } from './room-transit-panel.js';
import { facilities, capacities, newUtilities, residentDemand, utilityError, serviceBlock } from './room-utilities.js';
import { projects as greenProjects, forecast, projectError, airLimit, batteryCapacity } from './room-environment.js';
import { setupProduction } from './room-production.js';
import { setupPurchasing } from './room-purchasing.js';
import { setupPartners } from './room-partners.js';
import { setupHall } from './room-hall.js';
import { apartments, arrivalPeriod, housingPlan, housingError, minimumApproval, population,
  conditions, satisfaction, profileOf, citizens, dayLength, dayOf, greetingError, location as citizenPoint } from './room-citizens.js';
import { calls, duration, radius, roles, responseError } from './room-rescue.js';
import { sites, missionError } from './room-sites.js';
import { openSession, closeSession, receive, syncWorld, syncFreight, watchPlant } from './room-controls.js';
import { goods, stockLimit, powerCapacity } from './town/goods.js';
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
const renderHall = setupHall(send);
const renderPartners = setupPartners(send);
const renderPurchasing = setupPurchasing(send);
const renderRide = setupRides(send);
const renderSafety = setupSafety(send);
const renderHealthcare = setupHealthcare(send);
const renderEducation = setupEducation(send);
const renderTourism = setupTourism(send);
const renderEvents = setupEvents(send);
const renderTransit = setupTransit(send);
const renderProduction = setupProduction(send);

function send(action) {
  if (socket?.readyState !== WebSocket.OPEN) return;
  text('feedback', '');
  text('hall-error', '');
  text('exchange-status', '');
  text('buyer-feedback', '');
  text('industry-feedback', '');
  text('green-feedback', '');
  text('utility-feedback', '');
  text('transit-feedback', '');
  text('event-feedback', '');
  text('hotel-feedback', '');
  text('education-feedback', '');
  text('safety-feedback', '');
  text('health-feedback', '');
  text('ride-error', '');
  text('crew-feedback', '');
  text('greeting', '');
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

const utilityOrders = facilities.map(facility => {
  const { node, detail } = row('utility-sites', facility.name);
  const inspect = document.createElement('button'), build = document.createElement('button');
  inspect.id = 'inspect-' + facility.id;
  inspect.textContent = 'View in 3D';
  inspect.onclick = () => watchPlant(facility.id);
  build.id = 'build-' + facility.id;
  build.onclick = () => send({ type: 'utility', key: facility.id });
  node.append(inspect, build);
  return { facility, detail, build };
});

function renderUtilities(city) {
  const u = city.utilities ?? newUtilities();
  const homes = residentDemand(city);
  for (const [key, capacity] of Object.entries(capacities)) meter(key, u[key], capacity);
  const shortage = serviceBlock(u);
  text('utility-state', shortage ?? (u.water < 6 || u.wastewater > 18 ? 'Near capacity' : 'Service available'));
  el('utilities').classList.toggle('warning', !!shortage || u.water < 6 || u.wastewater > 18);
  text('utility-demand', 'Every 10s the city supplies 4 water and treats 4 wastewater. Residents use ' +
    homes + ' of each first, leaving ' + (4 - homes) + ' for industry plus stored capacity.');
  const last = u.last;
  text('utility-flow', last ? 'Last cycle · ' + last.batches + (last.batches === 1 ? ' batch · ' : ' batches · ') + last.pumped +
    ' extra water · ' + last.treated + ' extra treated · ' + last.recycled + (last.recycled === 1 ? ' part recovered · ' : ' parts recovered · ') +
    last.discarded + ' scrap discarded' : 'Basic service is included. Expand for higher demand.');
  for (const { facility, detail, build } of utilityOrders) {
    const error = utilityError(city, facility);
    detail.textContent = facility.detail + (error && error !== 'Installed' ? ' · ' + error : '');
    build.disabled = !!error;
    build.textContent = error === 'Installed' ? error : 'Build · ' + facility.credits + ' cr + ' + facility.parts + ' parts';
  }
}

const greenOrders = greenProjects.map(project => {
  const { node, detail } = row('green-projects', project.name);
  const button = document.createElement('button');
  button.id = 'order-' + project.id;
  button.onclick = () => send({ type: 'environment', key: project.id });
  node.append(button);
  return { project, detail, button };
});

function meter(key, value, capacity) {
  const bar = el(key + '-meter');
  bar.max = capacity;
  bar.value = value;
  text(key + '-level', Number(value.toFixed(1)) + ' / ' + capacity);
}

function renderEnvironment(city) {
  const env = city.environment;
  const air = env?.pollution ?? 0;
  const last = env?.last;
  const seconds = 10 - city.elapsed % 10;
  const next = forecast(city, city.elapsed + seconds);
  text('sky-phase', (next.day ? 'Daylight' : 'Night') + ' · +' + (next.solar + next.wind) + ' kWh in ' + seconds + 's');
  meter('grid', city.power, powerCapacity);
  meter('battery', env?.charge ?? 0, batteryCapacity);
  meter('air', air, 100);
  const state = air >= airLimit ? 'Unhealthy · manufacturing suspended' : air >= 50 ? 'Air quality warning' : 'Good air quality';
  el('environment').classList.toggle('warning', air >= 50);
  text('air-state', state);
  text('air-rule', 'Manufacturing pauses at ' + airLimit + ' pollution. Air clears by 1 every 10 seconds.');
  text('energy-flow', last ?
    'Last cycle · ' + (last.solar + last.wind) + ' kWh renewable · ' + last.stored + ' stored · ' +
    last.released + ' released · ' + last.spilled + ' unused · ' + last.emissions + ' pollution added · ' +
    (last.natural + last.filtered) + ' removed' : 'Build a renewable generator or industrial facility to start tracking cycles.');
  for (const { project, detail, button } of greenOrders) {
    const error = projectError(city, project);
    const price = project.credits + ' cr' + (project.parts ? ' + ' + project.parts + ' parts' : '');
    detail.textContent = project.detail + (error && error !== 'Installed' ? ' · ' + error : '');
    button.disabled = !!error;
    button.textContent = error === 'Installed' ? error : (project.id === 'cleanup' ? 'Clean up' : 'Install') + ' · ' + price;
  }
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
const neighbors = [];
const lots = apartments.map(lot => {
  const { node, detail } = row('lots', lot.name);
  const button = document.createElement('button');
  button.id = 'build-' + lot.id;
  button.onclick = () => send({ type: 'housing', key: lot.id });
  node.append(button);
  return { lot, detail, button };
});
const plan = housingPlan;
text('housing-plan', plan.units + ' homes per block · ' + plan.cost + ' cr · ' + plan.supplies +
  ' supplies · ' + plan.parts + ' parts · ' + plan.duration + 's to build. Keep 100 cr in reserve.');

function renderHousing() {
  const { capacity, approval } = population(city);
  const issues = conditions(city).issues;
  text('population', city.citizens.length + ' / ' + capacity + ' residents · ' + approval + '% satisfied');
  const status = city.citizens.length === capacity ? 'All finished homes occupied' :
    approval < minimumApproval ? 'Arrivals paused · Need ' + minimumApproval + '% satisfaction' :
    'Next resident in ' + (arrivalPeriod - city.elapsed % arrivalPeriod) + 's';
  text('arrival', [status, ...issues].join(' · '));
  for (const { lot, button, detail } of lots) {
    const block = city.housing?.[lot.id];
    const error = housingError(city, lot.id);
    button.disabled = !!error;
    button.textContent = block ? (block.open ? 'Open' : block.due - city.elapsed + 's left') : (error || 'Build');
    const names = city.citizens.filter(b => b.home === lot.id).map(b => b.name);
    detail.textContent = !block ? 'Available lot' : !block.open ? 'Under construction' :
      names.length + '/' + plan.units + ' occupied · ' + (names.join(', ') || 'Awaiting arrivals');
  }
  if (neighbors.length > city.citizens.length) {
    el('locals').replaceChildren();
    neighbors.length = 0;
  }
}

function neighbor(bot) {
  const profile = profileOf(bot);
  const home = apartments.find(a => a.id === bot.home);
  const { node, detail } = row('locals', profile.name + ' · ' + (home?.name ?? profile.job));
  node.style.setProperty('--tint', profile.color);
  const reply = document.createElement('span');
  detail.after(reply);
  const button = document.createElement('button');
  button.id = 'greet-' + (bot.home ? bot.name : profile.model);
  const select = document.createElement('select');
  if (bot.home) {
    select.setAttribute('aria-label', 'Job for ' + bot.name);
    for (const job of citizens) select.add(new Option(job.job, job.key));
    select.onchange = () => send({ type: 'assign', target: bot.name, job: select.value });
    node.append(select);
  }
  button.onclick = () => send({ type: 'greet', target: profile.name });
  node.append(button);
  return { button, detail, reply, select };
}

function renderCitizens() {
  const t = city.elapsed % dayLength;
  const phase = t < 40 ? 'Morning' : t < 150 ? 'Work shift' : t < 200 ? 'Leisure' : 'Night';
  text('day', 'Day ' + dayOf(city) + ' · ' + phase);
  city.citizens.forEach((bot, i) => {
    const profile = profileOf(bot);
    const { button, detail, reply, select } = neighbors[i] ??= neighbor(bot);
    select.disabled = !!(bot.career || bot.study || bot.visit || sick(bot));
    if (bot.home && select.value !== bot.job) select.value = bot.job;
    const { x, z } = citizenPoint(bot.bearing);
    const metres = me ? Math.ceil(Math.hypot(x - me.x, z - me.z)) + ' m · ' : '';
    const attendance = bot.attended === dayOf(city) ? (bot.onTime ? ' · Early bus bonus' : ' · Attended') : '';
    detail.textContent = (bot.commute?.line ? '' : metres) + bot.activity + attendance + ' · ' + bot.produced + ' units made · ' + satisfaction(city, bot) + '% satisfied';
    const error = greetingError(city, bot, me);
    button.disabled = !!error;
    button.textContent = error || 'Say hello';
    reply.textContent = bot.bonus ? '“Thanks, ' + bot.friend + '! ' + profile.greeting + '”' :
      bot.greeted === dayOf(city) ? 'Extra work completed for ' + bot.friend : '';
  });
}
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
for (const role of roles) el('role').add(new Option(role));
for (const call of calls) el('scenario').add(new Option(call.title, call.site));
el('scenario').onchange = renderRescue;
el('report').onclick = () => send({ type: 'dispatch', site: el('scenario').value });
el('respond').onclick = () => send({ type: 'respond', site: city.incident.site });
el('role').onchange = () => send({ type: 'role', role: el('role').value });

function renderRescue() {
  const event = city.incident;
  const role = el('role').value;
  const call = calls.find(c => c.site === (event?.site ?? el('scenario').value));
  const wait = Math.max(0, (city.nextCall ?? 0) - city.elapsed);
  el('dispatch').hidden = !!event;
  el('response').hidden = !event;
  el('rescue-nav').hidden = !event || !me;
  text('call-title', event ? call.title : 'Rescue missions');
  text('deadline', event ? event.due - city.elapsed + 's left' : wait ? 'Ready in ' + wait + 's' : duration + 's per call');
  const details = call.effect + ' · ' + call.reward + ' cr for a team rescue';
  if (!event) {
    text('call-info', details + '. ' + call.tasks.map(t => t.role).join(' → ') +
      '. Two players needed. City crews take over at timeout.');
    el('report').disabled = !!wait || role !== 'Dispatcher';
    text('report', role === 'Dispatcher' ? 'Start emergency' : 'Choose Dispatcher to start');
    const last = city.lastCall;
    text('call-result', !last ? '' : calls.find(c => c.site === last.site).title +
      (last.responder ? ' resolved by ' + last.first + ' and ' + last.responder : ' · City crews took over. No bonus.'));
    return;
  }
  text('call-result', '');
  text('call-info', (event.aided ? 'Partner team arrived · +30s. ' : '') + details + '. Two different players must respond within ' + radius + ' m of the beacon.');
  el('remaining').max = duration + (event.aided ? 30 : 0);
  el('remaining').value = event.due - city.elapsed;
  text('tasks', call.tasks.map((t, i) => (i === 0 && event.first ? '✓ ' + event.first : t.role) +
    ' · ' + t.action + ' · ' + t.units + ' ' + goods[t.key].label.toLowerCase()).join('\n'));
  const error = responseError(city, call, role, playerName, me);
  el('respond').disabled = !!error;
  text('respond', error || call.tasks[event.first ? 1 : 0].action);
  if (me) {
    const dx = call.pos[0] - me.x, dz = call.pos[1] - me.z;
    const distance = Math.ceil(Math.hypot(dx, dz));
    const turn = Math.atan2(dx, dz) - me.yaw;
    const angle = Math.atan2(Math.sin(turn), Math.cos(turn));
    const guide = distance <= radius ? 'In range' : Math.abs(angle) < 0.18 ? 'Straight ahead' :
      (angle > 0 ? 'Turn left ' : 'Turn right ') + Math.round(Math.abs(angle) * 180 / Math.PI) + '°';
    text('rescue-nav', call.title + ' · ' + distance + ' m · ' + guide + ' · ' + (event.due - city.elapsed) + 's');
  }
}

function renderMissions(player) {
  me = player;
  renderRide(city, me);
  renderCitizens();
  renderRescue();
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
  text('rate', (city.incident?.site === 'power' ? 0 : city.upgrades.includes('grid') ? 24 : 15) + ' kWh/min');
  text('time', city.elapsed + 's elapsed');
  text('prices', 'Prices in credits · refresh in ' + (30 - city.elapsed % 30) + 's');
  text('production', city.productionEnabled ? 'Pause production' : 'Start production');
  el('energy').disabled = city.power > 110 || city.credits < 25;
  const quantity = Number(el('quantity').value);
  for (const [key, item] of Object.entries(goods)) {
    const order = orders[key], stock = city.stock[key];
    const limit = stockLimit(city, key);
    order.detail.textContent = stock + ' / ' + item.capacity + (limit < item.capacity ? ' · ' + (item.capacity - limit) + ' inbound' : '');
    for (const side of ['buy', 'sell']) {
      const price = item[side] + city.prices[key], buying = side === 'buy';
      order[side].textContent = (buying ? 'Buy ' : 'Sell ') + quantity * price;
      order[side].disabled = buying ? stock + quantity > limit || city.credits < quantity * price : stock < quantity;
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
  text('hall-error', '');
  text('exchange-status', '');
  text('buyer-feedback', '');
  text('industry-feedback', '');
  text('green-feedback', '');
  text('utility-feedback', '');
  text('transit-feedback', '');
  text('event-feedback', '');
  text('hotel-feedback', '');
  text('education-feedback', '');
  text('safety-feedback', '');
  text('health-feedback', '');
  text('ride-error', '');
  text('crew-feedback', '');
  text('greeting', '');
  text('connection', 'Connecting…');
  const url = new URL('/__rooms', location.href);
  url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
  socket = new WebSocket(url);
  socket.onopen = () => send({ type: code ? 'join' : 'create', code, name });
  socket.onmessage = event => {
    const msg = JSON.parse(event.data);
    if (msg.error) {
      text('feedback', msg.error);
      if (city) text('hall-error', msg.error);
      if (city) text('exchange-status', msg.error);
      if (city) text('buyer-feedback', msg.error);
      if (city) text('industry-feedback', msg.error);
      if (city) text('green-feedback', msg.error);
      if (city) text('utility-feedback', msg.error);
      if (city) text('transit-feedback', msg.error);
      if (city) text('event-feedback', msg.error);
      if (city) text('hotel-feedback', msg.error);
      if (city) text('education-feedback', msg.error);
      if (city) text('safety-feedback', msg.error);
      if (city) text('health-feedback', msg.error);
      if (city) text('ride-error', msg.error);
      if (city) text('crew-feedback', msg.error);
      if (city) text('greeting', msg.error);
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
    syncWorld(city);
    renderSafety(city);
    renderHealthcare(city);
    renderEducation(city);
    renderTourism(city);
    renderEvents(city);
    renderTransit(city, msg.passengers);
    renderProduction(city);
    renderEnvironment(city);
    renderUtilities(city);
    syncFreight(city.links, msg.serverTime);
    renderPartners(city, msg.tradeId, msg.serverTime);
    renderPurchasing(city, msg.tradeId);
    renderHall(city, name, msg.code);
    renderHousing();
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
