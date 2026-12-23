import { randomBytes } from 'node:crypto';
import { goods, record } from '../src/town/economy.js';
import { calls } from '../src/room-rescue.js';

function negotiate(city, other, id, peer, msg) {
  const ours = city.links ??= [];
  const theirs = other.links ??= [];
  const a = ours.find(l => l.peer === peer);
  const b = theirs.find(l => l.peer === id);
  const log = (own, remote = own, credits = 0) => {
    record(own + ' · ' + peer, credits, city);
    record(remote + ' · ' + id, -credits, other);
  };
  if (msg.action === 'invite') {
    if (a || b) return 'Already connected or awaiting approval.';
    if (ours.length >= 6 || theirs.length >= 6) return 'A city has reached its six partnership limit.';
    ours.push({ peer, status: 'sent' });
    theirs.push({ peer: id, status: 'received' });
    return log('Partnership requested', 'Partnership invitation');
  }
  if (!a || !b) return 'No such partnership.';
  if (msg.action === 'end') {
    city.links = ours.filter(l => l !== a);
    other.links = theirs.filter(l => l !== b);
    return log(a.status === 'active' ? 'Partnership ended' : 'Invitation closed');
  }
  if (msg.action === 'sign' && a.status === 'received' && b.status === 'sent') {
    a.status = b.status = 'active';
    return log('Trade agreement signed');
  }
  if (a.status !== 'active' || b.status !== 'active') return 'Both cities must agree first.';
  if (msg.action === 'dismiss' && a.order) {
    delete a.order;
    delete b.order;
    return log('Request closed');
  }
  if (msg.action === 'accept') {
    const order = a.order;
    if (!order || order.from !== peer || b.order?.from !== peer) return 'No incoming offer.';
    if (order.kind === 'aid') {
      const incident = other.incident;
      if (!incident || incident.site !== order.site || incident.due !== order.due || incident.aided)
        return 'This call no longer needs aid. Dismiss the request.';
      if (city.stock.medicine < 2) return 'Need two medical kits to send a team.';
      city.stock.medicine -= 2;
      incident.due += 30;
      incident.aided = true;
      log('Sent rescue team · 2 medical kits', 'Rescue team arrived · +30s');
    } else {
      const { key, quantity, total } = order;
      if (other.stock[key] < quantity) return 'Seller needs more stock.';
      if (city.stock[key] + quantity > goods[key].capacity) return 'Buyer needs more storage.';
      if (city.credits < total) return 'Buyer needs more credits.';
      other.stock[key] -= quantity;
      city.stock[key] += quantity;
      const item = quantity + ' × ' + goods[key].label;
      log('Imported ' + item, 'Exported ' + item, -total);
    }
    delete a.order;
    delete b.order;
    return;
  }
  if (a.order || b.order) return 'Resolve the pending request first.';
  if (msg.action === 'offer') {
    const { key, quantity, total } = msg;
    if (typeof key !== 'string' || !Object.hasOwn(goods, key) || ![1, 5, 10].includes(quantity) ||
        !Number.isInteger(total) || total < 1 || total > 500) return 'Invalid sale terms.';
    if (city.stock[key] < quantity) return 'Not enough stock to offer.';
    a.order = b.order = { kind: 'sale', from: id, key, quantity, total };
    return log('Sale offered', 'Sale offer received');
  }
  if (msg.action === 'aid') {
    const incident = city.incident;
    if (!incident || incident.aided) return 'Need an active emergency without outside help.';
    if (ours.some(l => l.order?.kind === 'aid' && l.order.from === id && l.order.due === incident.due))
      return 'Already requesting aid for this emergency.';
    const title = calls.find(c => c.site === incident.site).title;
    a.order = b.order = { kind: 'aid', from: id, site: incident.site, due: incident.due, title };
    return log('Requested rescue team', 'Rescue team requested · ' + title);
  }
  return 'Unknown partnership action.';
}

export function setupExchange(db, rooms, read, update, broadcast) {
  // Public identifiers are independent of the private room access codes.
  db.exec('CREATE TABLE IF NOT EXISTS trade_ids (code TEXT PRIMARY KEY, id TEXT UNIQUE NOT NULL)');
  const register = db.prepare('INSERT INTO trade_ids VALUES (?, ?)');
  const lookup = db.prepare('SELECT id FROM trade_ids WHERE code = ?');
  const resolve = db.prepare('SELECT code FROM trade_ids WHERE id = ?');
  function identify(code) {
    const known = lookup.get(code);
    if (known) return known.id;
    const id = 'TC-' + randomBytes(6).toString('hex').toUpperCase();
    register.run(code, id);
    return id;
  }

  function handle(room, name, msg) {
    if (msg.revision !== room.city.revision) return 'City changed. Review the latest terms and retry.';
    const peer = msg.peer;
    if (typeof peer !== 'string' || !/^TC-[A-F0-9]{12}$/.test(peer) || peer === room.tradeId)
      return 'Enter another city’s trade ID.';
    const code = resolve.get(peer)?.code;
    if (!code) return 'Trade ID not found on this server.';
    const partner = rooms.get(code);
    const saved = partner?.saved ?? read.get(code).state;
    const city = structuredClone(room.city);
    const other = partner ? structuredClone(partner.city) : JSON.parse(saved);
    const error = negotiate(city, other, room.tradeId, peer, msg);
    if (error) return error;
    city.ledger[0].actor = name;
    city.revision++;
    other.revision++;
    const next = JSON.stringify(city), remote = JSON.stringify(other);
    // Publish neither snapshot until both conditional writes succeed.
    db.exec('BEGIN IMMEDIATE');
    try {
      if (!update.run(next, room.code, room.saved).changes || !update.run(remote, code, saved).changes) {
        db.exec('ROLLBACK');
        return 'A city changed elsewhere. Review the latest balances and retry.';
      }
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
    Object.assign(room, { saved: next, city });
    if (partner) Object.assign(partner, { saved: remote, city: other });
    broadcast(room);
    if (partner) broadcast(partner);
  }
  return { identify, handle };
}
