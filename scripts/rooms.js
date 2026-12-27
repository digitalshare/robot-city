import { safetyOrder, tickSafety } from './room-safety.js';
import { healthOrder } from './room-health.js';
import { educationOrder } from './room-education.js';
import { tourismOrder, tickTourism } from './room-tourism.js';
import { eventOrder, tickEvent } from './room-events.js';
import { ride, placeAtStop, applyTrips } from './room-rides.js';
import { transitOrder, tickTransit } from './room-transit.js';
import { utilityOrder } from './room-utilities.js';
import { environmentOrder, runEnvironment } from './room-environment.js';
import { industryOrder } from './room-industry.js';
import { configure, measure, marketReview } from './room-logistics.js';
import { setupExchange } from './room-exchange.js';
import { govern, tickGovernment } from './room-government.js';
import { assign, buildHousing, tickHousing } from './room-housing.js';
import { initCitizens, greet, tickCitizens } from './room-citizens.js';
import { roles } from '../src/room-rescue.js';
import { rescue, expireCall } from './room-rescue.js';
import { sites, missionError } from '../src/room-sites.js';
import { roomTerrain, spawn, input, step } from './room-motion.js';
import { randomBytes } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { WebSocketServer, WebSocket } from 'ws';
import { newEconomy, trade, tickEconomy, importEnergy, record } from '../src/town/economy.js';
import { plans } from '../src/town/plans.js';

function command(city, action, name, role, player, players) {
  switch (action.type) {
    case 'safety': return safetyOrder(city, action);
    case 'health': return healthOrder(city, action);
    case 'education': return educationOrder(city, action);
    case 'tourism': return tourismOrder(city, action);
    case 'event': return eventOrder(city, action);
    case 'transit': return transitOrder(city, action);
    case 'utility': return utilityOrder(city, action);
    case 'environment': return environmentOrder(city, action);
    case 'industry': return industryOrder(city, action);
    case 'logistics': return configure(city, action);
    case 'election':
    case 'budget':
    case 'vote': return govern(city, action, name, players);
    case 'housing': return buildHousing(city, action.key);
    case 'assign': return assign(city, action.target, action.job);
    case 'greet': return greet(city, name, player, action.target);
    case 'dispatch':
    case 'respond':
      return rescue(city, action, name, role, player);
    case 'mission': {
      const site = sites.find(s => s.id === action.key);
      if (!site) return 'Unknown site.';
      const error = missionError(city, site, role, name, player);
      if (error) return error;
      city.sites ??= {};
      const job = city.sites[site.id];
      if (!job) {
        city.stock.supplies -= site.supplies;
        city.stock.parts -= site.parts;
        city.sites[site.id] = { dispatcher: name };
        record('Delivered materials to ' + site.name, 0, city);
      } else {
        job.engineer = name;
        record('Opened ' + site.name, 0, city);
      }
      return null;
    }
    case 'trade':
      if (typeof action.key !== 'string' || ![1, 5, 10].includes(action.quantity) ||
          !Number.isSafeInteger(action.price)) return 'Invalid trade.';
      return trade(action.key, action.side, action.quantity, action.price, city);
    case 'power':
      return importEnergy(city);
    case 'production':
      if (typeof action.enabled !== 'boolean' || city.productionEnabled === action.enabled)
        return 'Production setting unchanged.';
      city.productionEnabled = action.enabled;
      record(action.enabled ? 'Started production' : 'Stopped production', 0, city);
      return null;
    case 'build': {
      const key = action.key;
      if (!['grid', 'factory'].includes(key) || city.project || city.upgrades.includes(key))
        return 'Project unavailable.';
      const plan = plans[key];
      if (city.credits < plan.credits + 100 || city.stock.parts < plan.parts || city.stock.supplies < plan.supplies)
        return 'Need materials and 100 cr remaining after funding.';
      city.stock.parts -= plan.parts;
      city.stock.supplies -= plan.supplies;
      city.project = { key, due: city.elapsed + plan.duration };
      record('Funded ' + plan.name, -plan.credits, city);
      return null;
    }
    default: return 'Unknown command.';
  }
}

function advance(city) {
  tickEconomy(1, city);
  tickCitizens(city);
  if (city.project && city.elapsed >= city.project.due) {
    const { key } = city.project;
    city.upgrades.push(key);
    city.project = null;
    record(plans[key].name + ' completed', 0, city);
  }
}

export function attachRooms(server, filename, interval = 1000, clock = Date.now) {
  const db = new DatabaseSync(filename);
  db.exec('CREATE TABLE IF NOT EXISTS rooms (code TEXT PRIMARY KEY, state TEXT NOT NULL)');
  const insert = db.prepare('INSERT INTO rooms VALUES (?, ?)');
  const read = db.prepare('SELECT state FROM rooms WHERE code = ?');
  const update = db.prepare('UPDATE rooms SET state = ? WHERE code = ? AND state = ?');
  const ws = new WebSocketServer({ noServer: true, maxPayload: 2048 });
  const rooms = new Map();
  const exchange = setupExchange(db, rooms, read, update, broadcast, clock);
  exchange.unload();

  function positions(room) {
    const avatars = Array.from(room.avatars.values(), ({ name, color, x, z, yaw, speed, drive, trip }) =>
      ({ name, color, x, z, yaw, speed, drive, trip }));
    const data = JSON.stringify({ type: 'positions', avatars });
    for (const client of room.avatars.keys()) {
      if (client.readyState === WebSocket.OPEN && client.bufferedAmount < 65536) client.send(data);
    }
  }

  function interact(room, client, msg) {
    const name = room.players.get(client);
    const now = Date.now();
    if (msg.type === 'exchange') return exchange.handle(room, name, msg);
    if (msg.type === 'role') {
      if (!roles.includes(msg.role)) return 'Unknown role.';
      client.role = msg.role;
      broadcast(room);
    } else if (msg.type === 'chat') {
      const body = typeof msg.body === 'string' ? msg.body.trim() : '';
      if (!body || body.length > 240) return 'Messages must contain 1–240 characters.';
      if (now < client.chatAfter) return 'Wait a moment before sending again.';
      client.chatAfter = now + 500;
      const line = { name, body };
      room.chat.push(line);
      if (room.chat.length > 40) room.chat.shift();
      const data = JSON.stringify({ type: 'chat', line });
      for (const peer of room.players.keys()) if (peer.readyState === WebSocket.OPEN) peer.send(data);
    } else if (msg.type === 'enter') {
      if (room.avatars.has(client)) return;
      room.inside ??= roomTerrain(room.seed);
      const player = spawn(room.avatars, name);
      if (room.city.transit) placeAtStop(room, player, 0);
      room.avatars.set(client, player);
      positions(room);
    } else if (msg.type === 'ride' || msg.type === 'leaveBus') {
      const error = ride(room, room.avatars.get(client), msg);
      if (error) return error;
      positions(room);
    } else if (msg.type === 'exit') {
      if (room.avatars.delete(client)) positions(room);
    } else if (msg.type === 'input') {
      const player = room.avatars.get(client);
      if (!player) return 'Enter the streets first.';
      if (player.trip) return;
      const previous = player.drive;
      const error = input(player, msg, now);
      if (previous !== player.drive) positions(room);
      return error;
    } else return commit(room, msg, client);
  }

  function broadcast(room) {
    const { region, firms, ...city } = room.city;
    const roles = Object.fromEntries([...room.players].map(([peer, name]) => [name, peer.role]));
    const passengers = [...room.avatars.values()].filter(p => p.trip?.aboard).map(p => p.trip.key);
    const payload = JSON.stringify({ passengers, code: room.code, tradeId: room.tradeId, serverTime: clock(), seed: room.seed, players: [...room.players.values()], roles, city });
    for (const client of room.players.keys()) {
      if (client.readyState === WebSocket.OPEN) client.send(payload);
    }
  }

  // A single synchronous compare-and-swap commits the entire change before any client sees it.
  function commit(room, action, client) {
    const city = structuredClone(room.city);
    const trips = new Map();
    if (action) {
      // Concurrent votes bind to the ballot ID, independent of other players' orders.
      if (action.type !== 'vote' && action.revision !== city.revision) return 'City changed. Review the latest figures and retry.';
      const name = room.players.get(client);
      const player = room.avatars.get(client);
      const error = command(city, action, name, client.role, player?.trip ? null : player, [...room.players.values()]);
      if (error) return error;
      // Closing a ballot also records a city-wide outcome after the final vote.
      const closed = action.type === 'vote' && !city.government.ballot;
      city.ledger[closed ? 1 : 0].actor = name;
      city.revision++;
    } else {
      const project = city.project;
      advance(city);
      const safetyChange = tickSafety(city);
      const completed = room.city.citizens.some((bot, i) =>
        (bot.study && !city.citizens[i].study) || (bot.visit && !city.citizens[i].visit));
      const fiscalChange = tickGovernment(city);
      const changed = tickHousing(city);
      for (const player of room.avatars.values()) {
        if (player.trip) trips.set(player, { ...player.trip });
      }
      const transitChange = tickTransit(city, [...trips.values()]);
      if (expireCall(city) || safetyChange || completed || transitChange || fiscalChange || changed || city.elapsed % 10 === 0 || (project && !city.project)) city.revision++;
    }
    measure(city, room.city, !action);
    if (!action) {
      if ((city.industry || city.environment || city.utilities) && city.elapsed % 10 === 0) {
        const before = { stock: { ...city.stock } };
        runEnvironment(city);
        measure(city, before, true);
      }
      if (city.event) {
        const before = { stock: { ...city.stock } };
        if (tickEvent(city) && city.revision === room.city.revision) city.revision++;
        measure(city, before);
      }
      if (city.tourism && city.elapsed % 10 === 0) {
        const before = { stock: { ...city.stock } };
        tickTourism(city);
        measure(city, before);
      }
      marketReview(city);
    }
    const next = JSON.stringify(city);
    if (!update.run(next, room.code, room.saved).changes) {
      room.saved = read.get(room.code).state;
      room.city = JSON.parse(room.saved);
      initCitizens(room.city);
      broadcast(room);
      return 'City updated elsewhere. Please retry.';
    }
    room.saved = next;
    room.city = city;
    if (trips.size) {
      applyTrips(room, trips);
      positions(room);
    }
    broadcast(room);
  }

  function join(client, msg) {
    const name = typeof msg.name === 'string' ? msg.name.trim() : '';
    if (!name || name.length > 24 || /[\x00-\x1f]/.test(name)) return 'Enter a name of 1–24 characters.';
    let code = msg.code;
    if (msg.type === 'create') {
      code = randomBytes(9).toString('hex').toUpperCase();
      insert.run(code, JSON.stringify({ ...newEconomy(), revision: 0, project: null }));
    } else if (msg.type !== 'join' || typeof code !== 'string' || !/^[A-F0-9]{18}$/.test(code))
      return 'Enter a valid room code.';
    let room = rooms.get(code);
    if (!room) {
      const row = read.get(code);
      if (!row) return 'Room not found.';
      room = { code, tradeId: exchange.identify(code), seed: parseInt(code.slice(0, 8), 16), avatars: new Map(), chat: [], players: new Map(), saved: row.state, city: JSON.parse(row.state) };
      initCitizens(room.city);
      rooms.set(code, room);
    }
    if (room.players.size >= 12) return 'Room full.';
    if ([...room.players.values()].some(n => n.toLowerCase() === name.toLowerCase()))
      return 'That name is already online.';
    client.role = 'Resident';
    client.room = room;
    room.players.set(client, name);
    broadcast(room);
    if (room.chat.length) client.send(JSON.stringify({ type: 'history', lines: room.chat }));
  }

  ws.on('connection', client => {
    client.alive = true;
    client.on('pong', () => { client.alive = true; });
    client.on('error', () => client.terminate());
    client.on('close', () => {
      const room = client.room;
      if (!room) return;
      room.players.delete(client);
      if (room.avatars.delete(client)) positions(room);
      if (!room.players.size) rooms.delete(room.code);
      else broadcast(room);
    });
    client.on('message', data => {
      let error;
      try {
        const msg = JSON.parse(data.toString());
        const room = client.room;
        if (!msg || typeof msg.type !== 'string') error = 'Invalid message.';
        else error = room ? interact(room, client, msg) : join(client, msg);
      } catch {
        error = 'Unable to process request.';
      }
      if (error) client.send(JSON.stringify({ error }));
    });
  });
  const motion = setInterval(() => {
    const now = Date.now();
    for (const room of rooms.values()) {
      if (room.avatars.size && step(room.avatars, room.inside, now)) positions(room);
    }
  }, 50);
  const heartbeat = setInterval(() => {
    for (const client of ws.clients) {
      if (!client.alive) client.terminate();
      else {
        client.alive = false;
        client.ping();
      }
    }
  }, 15000);
  const timer = setInterval(() => {
    exchange.unload();
    for (const room of rooms.values()) {
      try { if (!commit(room)) exchange.review(room); }
      catch { for (const client of room.players.keys()) client.close(1011, 'Storage unavailable'); }
    }
  }, interval);
  function upgrade(req, socket, head) {
    if (req.url !== '/__rooms') return;
    if (!['http', 'https'].some(protocol => req.headers.origin === protocol + '://' + req.headers.host))
      return socket.destroy();
    ws.handleUpgrade(req, socket, head, client => ws.emit('connection', client));
  }
  server.on('upgrade', upgrade);
  server.once('close', () => {
    clearInterval(timer);
    clearInterval(heartbeat);
    clearInterval(motion);
    for (const client of ws.clients) client.terminate();
    ws.close();
    db.close();
  });
}
