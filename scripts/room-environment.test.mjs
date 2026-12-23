import test from 'node:test';
import assert from 'node:assert/strict';
import { newEconomy } from '../src/town/economy.js';
import { forecast } from '../src/room-environment.js';
import { industryOrder } from './room-industry.js';
import { environmentOrder, runEnvironment } from './room-environment.js';

function setup(...keys) {
  const city = newEconomy();
  for (const key of keys) assert.equal(environmentOrder(city, { key }), undefined);
  return city;
}

function cycle(city) {
  city.elapsed += 10;
  runEnvironment(city);
}

test('orders enforce prices, unique installations, material costs and the cash reserve', () => {
  const city = setup();
  for (const key of ['cleanup', '__proto__', ['solar']]) assert.ok(environmentOrder(city, { key }));
  city.credits = 179;
  const order = () => environmentOrder(city, { key: 'solar', credits: 0 });
  assert.ok(order());
  city.credits++;
  city.stock.parts = 2;
  assert.ok(order());
  assert.equal(city.environment, undefined);
  city.stock.parts++;
  assert.equal(order(), undefined);
  assert.equal(city.credits, 100);
  assert.equal(city.stock.parts, 0);
  assert.equal(order(), 'Installed');
});

test('renewables track citizen night and work through grid outages', () => {
  const city = setup('solar', 'wind');
  city.incident = { site: 'power' };
  city.elapsed = 199;
  runEnvironment(city);
  assert.equal(city.power, 84);
  city.elapsed++;
  runEnvironment(city);
  assert.equal(city.power, 89);
  cycle(city);
  assert.equal(city.power, 92);
  assert.equal(city.generated, 8);
  assert.equal(forecast(city, 240).day, false);
  assert.equal(forecast(city, 250).day, true);
});

test('storage conserves energy, curtails overflow and releases at most 5 toward 50', () => {
  const city = setup('solar', 'battery');
  city.power = 120;
  cycle(city);
  assert.equal(city.power, 94);
  assert.equal(city.environment.charge, 30);
  city.power = 119;
  cycle(city);
  assert.equal(city.power, 120);
  assert.equal(city.generated, 5);
  assert.equal(city.environment.last.spilled, 3);
  city.elapsed = 200;
  city.power = 43;
  cycle(city);
  assert.equal(city.power, 48);
  cycle(city);
  assert.equal(city.power, 50);
  assert.equal(city.environment.charge, 23);
  assert.equal(city.generated, 5);
});

test('only completed batches emit, unhealthy air blocks work and cleanup cannot overspend', () => {
  const city = setup();
  industryOrder(city, { key: 'mine', operation: 'build' });
  industryOrder(city, { key: 'mine', operation: 'upgrade' });
  cycle(city);
  const env = city.environment;
  assert.equal(env.pollution, 5);
  env.pollution = 75;
  cycle(city);
  assert.equal(env.pollution, 74);
  assert.equal(city.industry.plants.mine.batches, 2);
  cycle(city);
  assert.equal(env.pollution, 79);
  city.credits = 120;
  environmentOrder(city, { key: 'cleanup' });
  assert.equal(env.pollution, 49);
  assert.ok(environmentOrder(city, { key: 'cleanup' }));
  assert.equal(city.credits, 100);
});

test('scrubber works during production pauses and preserves emergency energy', () => {
  const city = setup('filter');
  city.productionEnabled = false;
  city.environment.pollution = 10;
  city.power = 11;
  cycle(city);
  assert.equal(city.environment.pollution, 9);
  city.power = 11.5;
  cycle(city);
  assert.equal(city.environment.pollution, 1);
  assert.equal(city.power, 10);
  city.power = 20;
  cycle(city);
  assert.equal(city.environment.pollution, 0);
  assert.equal(city.power, 20);
});
