import { stationFor, districtFor } from './room-safety.js';
let safety;
import { hospital, beds, occupied } from './room-health.js';
let hospitalStatus;
import { campusFor } from './room-education.js';
let education;
import { siteFor, tourKey, itinerary } from './room-tourism.js';
let tourism, elapsed;
import { plaza, programFor, safetyHold } from './room-events.js';
let celebration, live;
import { lines, transitStatus } from './room-transit.js';
let networkState, riding = false;
import { facilities } from './room-utilities.js';
let utilities;
import { plants } from './room-industry.js';
let industry;
import { voyage, routes } from './room-freight.js';
let freight = [], serverTime, tracking;
const el = id => document.getElementById(id);
const keys = new Set();
let name, seed, view, onMove, jobs, incident, locals, blocks, transmit, driving, pulse, generation = 0;

function controls() {
  if (!view || riding) return;
  const down = (code, arrow) => Number(keys.has(code) || keys.has(arrow));
  transmit({ type: 'input', drive: driving,
    throttle: down('KeyW', 'ArrowUp') - down('KeyS', 'ArrowDown'),
    turn: down('KeyA', 'ArrowLeft') - down('KeyD', 'ArrowRight') });
  clearInterval(pulse);
  if (keys.size) pulse = setInterval(controls, 200);
}

function stop() {
  keys.clear();
  clearInterval(pulse);
  controls();
}

function key(event) {
  if (!view || riding || tracking || event.target.matches('input,select,textarea') ||
      !/^(Key[WASD]|Arrow(Up|Down|Left|Right))$/.test(event.code)) return;
  event.preventDefault();
  if (event.repeat) return;
  if (event.type === 'keydown') keys.add(event.code);
  else keys.delete(event.code);
  controls();
}
window.addEventListener('keydown', key);
window.addEventListener('keyup', key);
window.addEventListener('blur', stop);
document.addEventListener('visibilitychange', stop);
document.addEventListener('focusin', event => {
  if (event.target.matches('input,select,textarea')) stop();
});
for (const button of document.querySelectorAll('[data-key]')) {
  button.onpointerdown = event => {
    button.setPointerCapture(event.pointerId);
    keys.add(button.dataset.key);
    controls();
  };
  button.onlostpointercapture = () => {
    keys.delete(button.dataset.key);
    controls();
  };
}

function showMode() {
  el('drive').textContent = driving ? 'Exit drive' : 'Drive';
  el('drive').setAttribute('aria-pressed', String(driving));
}
el('drive').onclick = () => {
  driving = !driving;
  showMode();
  controls();
};
el('camera').onclick = () => {
  if (view) el('camera').textContent = view.toggle() ? 'Follow' : 'Overhead';
};

function follow(id) {
  tracking = id;
  view?.track(id);
  el('ship-camera').hidden = !id;
  el('street-controls').hidden = !!id || !!riding;
  if (id) stop();
}
el('back-to-city').onclick = () => follow(null);

export function syncFreight(links, now) {
  freight = (links ?? []).flatMap(l => l.shipment ? [l.shipment] : []);
  serverTime = now;
  view?.freight(freight, now);
  updateTracking();
}

function updateTracking() {
  if (tracking) {
    const station = stationFor(tracking);
    if (station) {
      const beat = safety?.units[station.id];
      el('ship-info').textContent = station.name + ' · ' + (beat === undefined ? 'Available site' : districtFor(beat)?.name ?? 'Standby');
      return;
    }
    if (tracking === hospital.id) {
      el('ship-info').textContent = hospitalStatus;
      return;
    }
    const campus = campusFor(tracking);
    if (campus) {
      el('ship-info').textContent = campus.name + (!campus.cost || education?.[campus.id] ? ' · Open' : ' · Available site');
      return;
    }
    const site = siteFor(tracking);
    if (site) {
      el('ship-info').textContent = site.name + (tourism?.built[site.id] ? ' · Open' : ' · Available site');
      return;
    }
    const group = tourism?.groups.find(g => tourKey(g) === tracking);
    if (group) {
      el('ship-info').textContent = itinerary(group, elapsed).label + ' · ' + group.count + (group.count === 1 ? ' guest' : ' guests');
      return;
    }
    if (tracking === plaza.id) {
      el('ship-info').textContent = celebration ? programFor(celebration).name + ' · ' + celebration.visitors + ' visitors' : plaza.name;
      return;
    }
    const line = lines.find(l => l.id === tracking);
    if (line) {
      el('ship-info').textContent = line.name + ' · ' + transitStatus(line, networkState?.buses[line.id]);
      return;
    }
    const utility = facilities.find(f => f.id === tracking);
    if (utility) {
      el('ship-info').textContent = utility.name + (utilities?.installed[utility.id] ? ' · Installed' : ' · Available site');
      return;
    }
    const plant = plants.find(p => p.id === tracking);
    if (plant) {
      const line = industry?.plants[plant.id];
      el('ship-info').textContent = plant.name + (line ? ' · Level ' + line.level + ' · ' + line.batches + (line.batches === 1 ? ' batch' : ' batches') : ' · Available site');
      return;
    }
    const ship = freight.find(s => s.id === tracking);
    if (!ship) return follow(null);
    const route = routes.find(r => r.key === ship.route);
    el('ship-info').textContent = route.name + ' · ' + voyage(ship, serverTime).status;
  }
}

export async function watchPlant(id) {
  if (!view) await el('streets').onclick();
  if (!view) return;
  follow(id);
  updateTracking();
  el('street-bar').scrollIntoView({ block: 'start' });
}

export async function watchShip(id) {
  if (!view) await el('streets').onclick();
  if (!view || !freight.some(s => s.id === id)) return;
  follow(id);
  updateTracking();
  el('street-bar').scrollIntoView({ block: 'start' });
}

function exit() {
  riding = false;
  follow(null);
  generation++;
  onMove?.(null);
  if (view) {
    view.destroy();
    view = null;
  }
  stop();
  el('street').hidden = true;
  el('streets').disabled = false;
  el('streets').textContent = 'Enter 3D city';
  el('street-status').textContent = '';
}
el('streets').onclick = async () => {
  if (view) {
    transmit({ type: 'exit' });
    exit();
    return;
  }
  const attempt = ++generation;
  el('streets').disabled = true;
  el('street-status').textContent = 'Loading city…';
  try {
    const { createWorld } = await import('./room-world.js');
    if (generation !== attempt) return;
    el('street').hidden = false;
    view = createWorld(seed, name);
    view.freight(freight, serverTime);
    view.transit(networkState);
    view.celebrate(celebration, live);
    view.campuses(education);
    view.stations(safety);
    view.waterfront(tourism, elapsed);
    view.build(jobs);
    view.industry(industry, utilities);
    view.alert(incident);
    view.residents(locals, blocks);
    driving = false;
    showMode();
    el('camera').textContent = 'Overhead';
    el('streets').disabled = false;
    el('streets').textContent = 'Exit 3D city';
    transmit({ type: 'enter' });
    el('street-bar').scrollIntoView({ block: 'start' });
  } catch (error) {
    exit();
    el('street-status').textContent = '3D unavailable. Check WebGL support and try again.';
    console.error(error);
  }
};

el('chat').onsubmit = event => {
  event.preventDefault();
  const body = el('message').value.trim();
  if (!body || !transmit) return;
  transmit({ type: 'chat', body });
  el('message').value = '';
};

function message(line) {
  const log = el('messages');
  const row = document.createElement('div'), author = document.createElement('b');
  author.textContent = line.name;
  row.append(author, ' · ', line.body);
  log.append(row);
  if (log.children.length > 40) log.firstChild.remove();
  log.scrollTop = log.scrollHeight;
}

export function syncWorld(city) {
  const { sites: state, incident: event, citizens: residents, housing, industry: district, utilities: network, transit } = city;
  hospitalStatus = 'City hospital · ' + occupied(city) + ' / ' + beds(city) + ' beds in use';
  education = city.education;
  safety = city.safety;
  view?.stations(safety);
  view?.campuses(education);
  tourism = city.tourism;
  elapsed = city.elapsed;
  view?.waterfront(tourism, elapsed);
  celebration = city.event;
  live = !!celebration && celebration.seconds > 0 && !safetyHold(city);
  view?.celebrate(celebration, live);
  networkState = transit;
  view?.transit(transit);
  utilities = network;
  industry = district;
  view?.industry(district, network);
  blocks = housing;
  locals = residents;
  view?.residents(locals, blocks);
  incident = event;
  view?.alert(event);
  jobs = state;
  view?.build(jobs);
}
export function openSession(player, worldSeed, send, move) {
  onMove = move;
  name = player;
  seed = worldSeed;
  transmit = send;
}
export function closeSession() {
  exit();
  transmit = null;
  el('messages').replaceChildren();
  el('message').value = '';
}
export function receive(msg) {
  if (msg.type === 'chat') message(msg.line);
  if (msg.type === 'history') msg.lines.forEach(message);
  if (msg.type === 'positions' && view) {
    view.update(msg.avatars);
    const me = msg.avatars.find(p => p.name === name);
    if (riding !== !!me?.trip) {
      riding = !!me?.trip;
      clearInterval(pulse);
      keys.clear();
      follow(null);
      driving = !!me?.drive;
      showMode();
    }
    onMove(me);
    if (me) el('street-status').textContent = msg.avatars.length + ' on the streets · ' +
      (me.trip ? (me.trip.aboard ? 'On bus' : 'At station') : me.drive ? 'Driving' : 'Robot') + ' · ' + Math.round(Math.abs(me.speed) * 3.6) + ' km/h';
  }
}
