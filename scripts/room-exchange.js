import { allowance, keys, outlook, reviewPeriod } from '../src/room-logistics.js';
import { buyingContracts, charge, measure } from './room-logistics.js';
import { routes, schedule } from '../src/room-freight.js';
import { stockLimit } from '../src/town/goods.js';
import { randomBytes } from 'node:crypto';
import { goods, record } from '../src/town/economy.js';
import { calls } from '../src/room-rescue.js';

function negotiate(city, other, id, peer, msg, now, automatic) {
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
  if (msg.action === 'cancelContract' && a.contract && b.contract) {
    delete a.contract;
    delete b.contract;
    return log('Future deliveries canceled');
  }
  if (a.shipment || b.shipment) return 'Wait for the ship to arrive.';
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
  if (a.contract && !automatic) return 'Cancel future deliveries first.';
  if (msg.action === 'dismiss' && a.order) {
    delete a.order;
    delete b.order;
    return log('Request closed');
  }
  if (msg.action === 'accept') {
    const order = automatic ? a.contract : a.order;
    if (!order || order.from !== peer || (automatic ? b.contract : b.order)?.from !== peer) return 'No incoming offer.';
    if (order.loads && !automatic) {
      a.contract = b.contract = { ...order, remaining: order.loads };
      delete a.order;
      delete b.order;
      return log('Signed supply contract', 'Supply contract accepted');
    }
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
      if (automatic) {
        if (!city.logistics?.enabled || !outlook(city, key).need || allowance(city) < total)
          return 'No approved demand.';
        if (other.stock[key] < quantity + 5) return 'Supplier reserve protected.';
        charge(city, total);
        const remaining = order.remaining - 1;
        if (remaining) a.contract = b.contract = { ...order, remaining };
        else {
          delete a.contract;
          delete b.contract;
        }
      }
      if (other.stock[key] < quantity) return 'Seller needs more stock.';
      if (city.stock[key] + quantity > stockLimit(city, key)) return 'Buyer needs more storage.';
      if (city.credits < total) return 'Buyer needs more credits.';
      other.stock[key] -= quantity;
      const item = quantity + ' × ' + goods[key].label;
      if (order.route) {
        const route = routes.find(r => r.key === order.route);
        const shipment = { ...order, ...schedule(route, now), id: randomBytes(10).toString('hex') };
        const berth = links => [0, 1, 2, 3, 4, 5].find(n => !links.some(l => l.shipment?.berth === n));
        a.shipment = { ...shipment, incoming: true, berth: berth(ours) };
        b.shipment = { ...shipment, incoming: false, berth: berth(theirs) };
        log('Booked import ' + item, 'Loaded ' + item, -total);
      } else {
        city.stock[key] += quantity;
        log('Imported ' + item, 'Exported ' + item, -total);
      }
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
    const route = msg.route ?? '';
    if (route !== '' && !routes.some(r => r.key === route)) return 'Unknown shipping route.';
    const loads = msg.loads ?? 1;
    if (![1, 3, 6].includes(loads) || (loads > 1 && !route)) return 'Recurring contracts require scheduled freight.';
    a.order = b.order = { kind: 'sale', from: id, key, quantity, total, route, loads: loads > 1 ? loads : 0 };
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

export function setupExchange(db, rooms, read, update, broadcast, clock) {
  db.exec('CREATE TABLE IF NOT EXISTS sailings (id TEXT PRIMARY KEY, buyer TEXT, seller TEXT, arrive INTEGER)');
  db.exec('CREATE INDEX IF NOT EXISTS arrival_time ON sailings(arrive)');
  const book = db.prepare('INSERT INTO sailings VALUES (?, ?, ?, ?)');
  const due = db.prepare('SELECT * FROM sailings WHERE arrive <= ?');
  const remove = db.prepare('DELETE FROM sailings WHERE id = ?');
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
    return transact(room, code, peer, name, msg);
  }

  function transact(room, code, peer, name, msg, delivery, automatic = false) {
    const partner = rooms.get(code);
    const saved = partner?.saved ?? read.get(code).state;
    const city = structuredClone(room.city);
    const other = partner ? structuredClone(partner.city) : JSON.parse(saved);
    let booking;
    if (delivery) {
      const a = city.links.find(l => l.shipment?.id === delivery.id);
      const b = other.links.find(l => l.shipment?.id === delivery.id);
      if (!a?.shipment.incoming || !b || b.shipment.incoming) throw new Error('Mismatched cargo manifests');
      const { key, quantity } = a.shipment;
      if (city.stock[key] + quantity > goods[key].capacity) throw new Error('Missing reserved storage');
      city.stock[key] += quantity;
      const item = quantity + ' × ' + goods[key].label;
      record('Unloaded ' + item + ' · ' + peer, 0, city);
      record('Delivered ' + item + ' · ' + room.tradeId, 0, other);
      delete a.shipment;
      delete b.shipment;
    } else {
      const error = negotiate(city, other, room.tradeId, peer, msg, clock(), automatic);
      if (error) return error;
      measure(city, room.city);
      measure(other, partner?.city ?? JSON.parse(saved));
      city.ledger[0].actor = name;
      if (msg.action === 'accept') booking = city.links.find(l => l.peer === peer).shipment;
    }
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
      if (booking) book.run(booking.id, room.code, code, booking.arrive);
      if (delivery && !remove.run(delivery.id).changes) throw new Error('Shipment already unloaded');
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
    Object.assign(room, { saved: next, city });
    if (partner) Object.assign(partner, { saved: remote, city: other });
    if (rooms.has(room.code)) broadcast(room);
    if (partner) broadcast(partner);
  }
  function unload() {
    for (const delivery of due.all(clock())) {
      const { buyer, seller } = delivery;
      try {
        let room = rooms.get(buyer);
        if (!room) {
          const saved = read.get(buyer).state;
          room = { code: buyer, tradeId: identify(buyer), saved, city: JSON.parse(saved) };
        }
        transact(room, seller, identify(seller), null, null, delivery);
      } catch (error) {
        // The transaction leaves the sailing queued for the next tick.
        console.error('Cargo delivery deferred', delivery.id, error.message);
      }
    }
  }
  // Only the server tick can exercise a contract. Re-read the buyer after each commit.
  function review(room) {
    if (!room.city.logistics?.enabled || room.city.elapsed % reviewPeriod) return;
    for (const key of keys) {
      if (!outlook(room.city, key).need) continue;
      const offers = buyingContracts(room.city, key)
        .filter(l => !l.shipment && l.contract.total <= allowance(room.city))
        .sort((a, b) => a.contract.total / a.contract.quantity - b.contract.total / b.contract.quantity);
      for (const { peer } of offers) {
        const code = resolve.get(peer).code;
        if (!transact(room, code, peer, 'Auto buyer', { action: 'accept' }, null, true)) break;
      }
    }
  }
  return { identify, handle, unload, review };
}
