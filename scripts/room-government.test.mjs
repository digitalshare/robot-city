import test from 'node:test';
import assert from 'node:assert/strict';
import { govern, tickGovernment } from './room-government.js';
import { initCitizens } from './room-citizens.js';
import { population } from '../src/room-citizens.js';
import { newEconomy } from '../src/town/economy.js';

const policy = { type: 'budget', tax: 2, parks: true, power: true };
const election = { type: 'election' };
function setup() {
  const city = { ...newEconomy(), revision: 0 };
  initCitizens(city);
  function act(action, name = 'Ada') {
    const error = govern(city, action, name, ['Ada', 'Bo']);
    if (!error) city.revision++;
    return error;
  }
  function vote(choice, name, id = city.government.ballot?.id) {
    return act({ type: 'vote', choice, id }, name);
  }
  function unanimous(choice) {
    assert.equal(vote(choice, 'Ada'), undefined);
    assert.equal(vote(choice, 'Bo'), undefined);
  }
  act(election);
  return { city, act, vote, unanimous };
}

test('elections reject late voters, duplicate names, invalid candidates, ties and ballot replays', () => {
  const { city, act, vote } = setup();
  const gov = city.government;
  const first = gov.ballot.id;
  assert.ok(act(election));
  assert.ok(vote('Ada', 'Cal'));
  assert.ok(vote('Cal', 'Ada'));
  assert.equal(vote('Ada', 'Ada'), undefined);
  assert.ok(vote('Bo', 'ADA'));
  vote('Bo', 'Bo');
  assert.equal(gov.mayor, null);
  act(election);
  assert.ok(vote('Ada', 'Ada', first));
  vote('Bo', 'Bo');
  city.elapsed = gov.ballot.due;
  assert.ok(vote('Bo', 'Ada'));
  tickGovernment(city);
  assert.equal(gov.ballot, null);
  assert.equal(gov.mayor, null);
});

test('a budget needs the mayor, a valid policy and both majorities', () => {
  const { city, act, unanimous, vote } = setup();
  unanimous('Ada');
  assert.ok(act(election));
  assert.ok(act(policy, 'Bo'));
  assert.ok(act({ ...policy, tax: -1 }));
  assert.ok(act({ ...policy, parks: 'false' }));
  act({ ...policy, parks: false });
  unanimous('Yes');
  assert.equal(city.government.policy.tax, 0);
  assert.equal(city.government.result.citizens.filter(v => v.yes).length, 1);
  act(policy);
  vote('Yes', 'Ada');
  vote('No', 'Bo');
  assert.equal(city.government.policy.tax, 0);
  act(policy);
  unanimous('Yes');
  assert.equal(city.government.policy.tax, 2);
  city.elapsed = 211;
  assert.ok(act(policy));
  city.elapsed = 240;
  tickGovernment(city);
  assert.equal(city.government.mayor, null);
  assert.ok(act(policy));
  assert.equal(act(election), undefined);
});

test('a collection runs once, caps backup power, suspends services below reserve and recovers', () => {
  const { city, act, unanimous } = setup();
  unanimous('Ada');
  act(policy);
  unanimous('Yes');
  city.power = 118;
  city.elapsed = 60;
  assert.equal(tickGovernment(city), true);
  assert.equal(tickGovernment(city), false);
  assert.equal(city.credits, 591);
  assert.equal(city.power, 120);
  assert.equal(population(city).approval, 94);
  city.credits = 100;
  city.elapsed = 120;
  tickGovernment(city);
  assert.equal(city.credits, 106);
  assert.equal(city.government.statement.suspended, true);
  assert.equal(population(city).approval, 86);
  city.elapsed = 180;
  city.credits = 109;
  tickGovernment(city);
  assert.equal(city.credits, 100);
  assert.equal(city.government.statement.parks, true);
});
