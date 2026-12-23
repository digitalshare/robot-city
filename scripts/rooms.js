import { randomBytes } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { WebSocketServer, WebSocket } from 'ws';
import { newEconomy, trade, tickEconomy, importEnergy, record } from '../src/town/economy.js';
import { plans } from '../src/town/plans.js';

function command(city, action) {
  switch (action.type) {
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
  if (city.project && city.elapsed >= city.project.due) {
    const { key } = city.project;
    city.upgrades.push(key);
    city.project = null;
    record(plans[key].name + ' completed', 0, city);
  }
}

export function attachRooms(server, filename, interval = 1000) {
  const db = new DatabaseSync(filename);
  db.exec('CREATE TABLE IF NOT EXISTS rooms (code TEXT PRIMARY KEY, state TEXT NOT NULL)');
  const insert = db.prepare('INSERT INTO rooms VALUES (?, ?)');
  const read = db.prepare('SELECT state FROM rooms WHERE code = ?');
  const update = db.prepare('UPDATE rooms SET state = ? WHERE code = ? AND state = ?');
  const ws = new WebSocketServer({ noServer: true, maxPayload: 2048 });
  const rooms = new Map();

  function broadcast(room) {
    const { region, firms, ...city } = room.city;
    const payload = JSON.stringify({ code: room.code, players: [...room.players.values()], city });
    for (const client of room.players.keys()) {
      if (client.readyState === WebSocket.OPEN) client.send(payload);
    }
  }

  // A single synchronous compare-and-swap commits the entire change before any client sees it.
  function commit(room, action, name) {
    const city = structuredClone(room.city);
    if (action) {
      if (action.revision !== city.revision) return 'City changed. Review the latest figures and retry.';
      const error = command(city, action);
      if (error) return error;
      city.ledger[0].actor = name;
      city.revision++;
    } else {
      const project = city.project;
      advance(city);
      if (city.elapsed % 10 === 0 || (project && !city.project)) city.revision++;
    }
    const next = JSON.stringify(city);
    if (!update.run(next, room.code, room.saved).changes) {
      room.saved = read.get(room.code).state;
      room.city = JSON.parse(room.saved);
      broadcast(room);
      return 'City updated elsewhere. Please retry.';
    }
    room.saved = next;
    room.city = city;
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
      room = { code, players: new Map(), saved: row.state, city: JSON.parse(row.state) };
      rooms.set(code, room);
    }
    if (room.players.size >= 12) return 'Room full.';
    if ([...room.players.values()].some(n => n.toLowerCase() === name.toLowerCase()))
      return 'That name is already online.';
    client.room = room;
    room.players.set(client, name);
    broadcast(room);
  }

  ws.on('connection', client => {
    client.alive = true;
    client.on('pong', () => { client.alive = true; });
    client.on('error', () => client.terminate());
    client.on('close', () => {
      const room = client.room;
      if (!room) return;
      room.players.delete(client);
      if (!room.players.size) rooms.delete(room.code);
      else broadcast(room);
    });
    client.on('message', data => {
      let error;
      try {
        const msg = JSON.parse(data.toString());
        const room = client.room;
        if (!msg || typeof msg.type !== 'string') error = 'Invalid message.';
        else error = room ? commit(room, msg, room.players.get(client)) : join(client, msg);
      } catch {
        error = 'Unable to process request.';
      }
      if (error) client.send(JSON.stringify({ error }));
    });
  });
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
    for (const room of rooms.values()) {
      try { commit(room); }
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
    for (const client of ws.clients) client.terminate();
    ws.close();
    db.close();
  });
}
