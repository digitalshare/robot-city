import { ballotSeconds, termSeconds, fiscalPeriod, taxRates, forecast, describe, tally, voterFor,
  newGovernment } from '../src/room-government.js';
import { profileOf, satisfaction } from '../src/room-citizens.js';
import { powerCapacity, record } from '../src/town/economy.js';

function citizenVote(city, bot, policy) {
  const { net } = forecast(policy, city.citizens.length);
  const likesPower = profileOf(bot).key === 'parts' || city.power < 40;
  const preferred = likesPower ? policy.power : policy.parks;
  const affordable = city.credits + net >= 100 || net >= 0;
  let yes = policy.tax === 0;
  if (policy.tax === 2) yes = preferred || city.credits < 150;
  if (policy.tax === 4) yes = policy.power && policy.parks && satisfaction(city, bot) >= 65;
  return { name: bot.name, yes: affordable && yes, preference: likesPower ? 'Backup power' : 'Parks' };
}

function closeBallot(city) {
  const gov = city.government;
  const b = gov.ballot;
  const counts = tally(b);
  const winner = counts.find(t => t.count > b.electorate.length / 2);
  let outcome;
  if (b.kind === 'election') {
    if (winner) {
      gov.mayor = winner.option;
      gov.termEnd = city.elapsed + termSeconds;
    }
    outcome = winner ? winner.option + ' elected mayor' : 'No majority · reopen the election';
  } else {
    const support = b.citizens.filter(v => v.yes).length;
    const approved = winner?.option === 'Yes' && support > b.citizens.length / 2;
    if (approved) gov.policy = b.policy;
    outcome = (approved ? 'Budget approved' : 'Budget rejected') + ' · ' + describe(b.policy);
  }
  gov.result = { outcome, counts, citizens: b.citizens, total: b.electorate.length };
  gov.ballot = null;
  record(outcome, 0, city);
}

export function govern(city, action, name, players) {
  const gov = city.government ??= newGovernment();
  const b = gov.ballot;
  if (action.type === 'vote') {
    if (!b || b.id !== action.id || city.elapsed >= b.due) return 'This ballot has closed.';
    const voter = voterFor(b, name);
    if (!voter || b.votes.some(v => v.voter === voter)) return 'Ineligible or already voted.';
    if (!b.options.includes(action.choice)) return 'Invalid ballot choice.';
    b.votes.push({ voter, choice: action.choice });
    record('Voted in ' + b.kind, 0, city);
    if (b.votes.length === b.electorate.length) closeBallot(city);
    return;
  }
  if (b) return 'A ballot is already open.';
  const ballot = { id: city.revision + 1, due: city.elapsed + ballotSeconds,
    electorate: players, votes: [], options: players, kind: 'election', citizens: [] };
  if (action.type === 'election') {
    if (gov.mayor) return 'The current term is still active.';
    record('Mayoral election opened', 0, city);
  } else {
    if (gov.mayor?.toLowerCase() !== name.toLowerCase()) return 'Only the mayor can propose a budget.';
    if (ballot.due > gov.termEnd) return 'Too little time left in this term.';
    const { tax, parks, power } = action;
    if (!taxRates.includes(tax) || typeof parks !== 'boolean' || typeof power !== 'boolean')
      return 'Invalid budget.';
    ballot.kind = 'budget';
    ballot.options = ['Yes', 'No'];
    ballot.policy = { tax, parks, power };
    ballot.citizens = city.citizens.map(bot => citizenVote(city, bot, ballot.policy));
    record('Budget proposed · ' + describe(ballot.policy), 0, city);
  }
  gov.ballot = ballot;
}

export function tickGovernment(city) {
  const gov = city.government;
  if (!gov) return false;
  let changed = false;
  if (gov.ballot && city.elapsed >= gov.ballot.due) {
    closeBallot(city);
    changed = true;
  }
  if (gov.mayor && city.elapsed >= gov.termEnd) {
    record(gov.mayor + ' finished their term', 0, city);
    gov.mayor = null;
    changed = true;
  }
  if (city.elapsed % fiscalPeriod || gov.statement?.time === city.elapsed) return changed;
  const { revenue, cost } = forecast(gov.policy, city.citizens.length);
  if (revenue) record('Resident taxes', revenue, city);
  const funded = city.credits >= 100 + cost;
  if (cost) record(funded ? 'Public services' : 'Services suspended · reserve protected', funded ? -cost : 0, city);
  const parks = funded && gov.policy.parks;
  const power = funded && gov.policy.power ? Math.min(10, powerCapacity - city.power) : 0;
  city.power += power;
  gov.statement = { time: city.elapsed, revenue, spent: funded ? cost : 0, parks, power, suspended: !!cost && !funded };
  return true;
}
