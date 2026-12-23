import assert from 'node:assert/strict';
import test, { beforeEach } from 'node:test';
import { economy, record, restoreEconomy, startIncident, tickEconomy } from '../src/town/economy.js';
import { negotiate, offer, send } from '../src/town/region.js';
import { persistRoster, restoreRoster } from '../src/town/robots.js';

const ship = (...args) => send(economy, record, ...args);
const reload = () => restoreEconomy(JSON.parse(JSON.stringify(economy)));
beforeEach(() => {
  restoreEconomy(null);
  economy.productionEnabled = false;
});

test('each partner produces its specialties and consumes its own inputs every market round', () => {
  tickEconomy(29);
  assert.equal(economy.region.iron.stock.parts, 8);
  tickEconomy(1);
  const { iron, green, nexus } = economy.region;
  assert.equal(iron.stock.parts, 10);
  assert.equal(iron.stock.power, 1);
  assert.equal(green.stock.supplies, 10);
  assert.equal(green.stock.power, 10);
  assert.equal(green.stock.medicine, 1);
  assert.equal(nexus.stock.medicine, 10);
  assert.equal(nexus.stock.parts, 1);
  tickEconomy(300);
  assert.equal(iron.stock.parts, 12);
  assert.equal(iron.stock.power, 0);
});

test('roster reload preserves a paid import, busy lane and exactly one arrival', t => {
  let saved;
  globalThis.localStorage = { setItem: (_, value) => saved = value, getItem: () => saved };
  t.after(() => delete globalThis.localStorage);
  const price = offer(economy, 'iron', 'parts', 'import');
  assert.equal(ship('iron', 'parts', 'import', price), null);
  tickEconomy(12);
  persistRoster();
  restoreEconomy(null);
  restoreRoster();
  assert.equal(economy.credits, 600 - price.debit);
  assert.equal(economy.region.iron.stock.parts, 7);
  assert.match(ship('iron', 'medicine', 'export'), /occupied/);
  tickEconomy(7);
  assert.equal(economy.stock.parts, 32);
  tickEconomy(1);
  assert.equal(economy.stock.parts, 37);
  reload();
  tickEconomy(60);
  assert.equal(economy.region.iron.delivered, 1);
  assert.equal(economy.stock.parts, 37);
  assert.equal(economy.spent, price.debit);
});

test('concurrent imports wait intact when another delivery fills the depot', () => {
  economy.stock.parts = 55;
  assert.equal(ship('iron', 'parts', 'import'), null);
  assert.equal(ship('green', 'parts', 'import'), null);
  tickEconomy(40);
  assert.equal(economy.stock.parts, 60);
  assert.ok(economy.region.green.trip);
  reload();
  economy.stock.parts -= 5;
  tickEconomy(1);
  assert.equal(economy.stock.parts, 60);
  assert.equal(economy.region.green.trip, null);
});

test('exports reserve partner funds and local stock, then pay the locked quote after reload', () => {
  const price = offer(economy, 'nexus', 'parts', 'export');
  ship('nexus', 'parts', 'export');
  assert.equal(economy.stock.parts, 27);
  assert.equal(economy.region.nexus.credits, 500 - price.payout);
  assert.equal(economy.credits, 600 - price.fee);
  tickEconomy(39);
  reload();
  assert.equal(economy.earned, 0);
  tickEconomy(1);
  assert.equal(economy.earned, price.payout);
  assert.equal(economy.region.nexus.balance, price.payout - price.fee);
  assert.equal(economy.region.nexus.stock.parts, 2);
  tickEconomy(100);
  assert.equal(economy.earned, price.payout);
});

test('aid, treaties, alliance and emergency assistance use trust and preserve power reserve', () => {
  assert.ok(negotiate(economy, 'iron'));
  economy.power = 19;
  assert.match(ship('iron', 'power', 'give'), /reserve/);
  economy.power = 20;
  assert.equal(ship('iron', 'power', 'give'), null);
  assert.equal(economy.power, 10);
  tickEconomy(30);
  assert.equal(negotiate(economy, 'iron'), null);
  assert.equal(offer(economy, 'iron', 'parts', 'import').fee, 2);
  tickEconomy(10);
  assert.equal(ship('iron', 'power', 'give'), null);
  tickEconomy(20);
  reload();
  assert.equal(economy.region.iron.trust, 60);
  assert.ok(ship('iron', 'parts', 'request'));
  startIncident('power');
  const balance = economy.credits;
  assert.equal(ship('iron', 'parts', 'request'), null);
  tickEconomy(20);
  assert.equal(economy.credits, balance);
  assert.equal(economy.region.iron.trust, 50);
  assert.equal(economy.stock.parts, 37);
  assert.equal(negotiate(economy, 'iron'), null);
  assert.equal(offer(economy, 'iron', 'parts', 'import').fee, 4);
});

test('stale quotes, invalid keys and insufficient funds reject without partial transfers', () => {
  const price = offer(economy, 'iron', 'parts', 'import');
  economy.region.iron.stock.parts = 4;
  const before = structuredClone(economy);
  assert.match(ship('iron', 'parts', 'import', price), /Quote/);
  assert.ok(ship('constructor', 'parts', 'import'));
  assert.ok(ship('iron', '__proto__', 'export'));
  assert.ok(ship('iron', 'parts', 'bad'));
  assert.deepEqual(economy, before);
  economy.credits = 0;
  assert.ok(ship('iron', 'power', 'import'));
  assert.equal(economy.region.iron.stock.power, 2);
});

test('legacy and malformed regional saves cannot create a payout', () => {
  const saved = structuredClone(economy);
  delete saved.region;
  restoreEconomy(saved);
  assert.equal(economy.region.iron.trust, 30);
  economy.region.iron.trip = { kind: 'export', key: 'parts', due: 1, payout: 90000 };
  reload();
  tickEconomy(2);
  assert.equal(economy.region.iron.trip, null);
  assert.equal(economy.earned, 0);
});
