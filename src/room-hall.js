import { ballotSeconds, fiscalPeriod, taxRates, services, describe, forecast, newGovernment, tally, voterFor } from './room-government.js';

const el = id => document.getElementById(id);
const text = (id, value) => el(id).textContent = value;
const amount = net => (net > 0 ? '+' : '') + net + ' cr';

export function setupHall(send) {
  let residents, previous, ballotKey;
  const draft = () => ({ tax: Number(el('tax').value), parks: el('parks').checked, power: el('backup').checked });
  function estimate() {
    const { net } = forecast(draft(), residents);
    text('estimate', 'Projected change · ' + amount(net) + '/min');
  }
  for (const rate of taxRates) el('tax').add(new Option(rate + ' cr', rate));
  el('tax').onchange = estimate;
  for (const service of services) {
    const label = document.createElement('label');
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.id = service.key === 'power' ? 'backup' : service.key;
    box.onchange = estimate;
    label.append(box, service.name + ' · ' + service.cost + ' cr/min · ' + service.benefit);
    el('services').append(label);
  }
  el('elect').onclick = () => send({ type: 'election' });
  el('propose').onclick = () => send({ type: 'budget', ...draft() });

  return (city, name, code) => {
    const gov = city.government ?? newGovernment();
    const { mayor, termEnd, policy, ballot, result, statement } = gov;
    residents = city.citizens.length;
    const { revenue, cost, net } = forecast(policy, residents);
    text('mayor', mayor ? 'Mayor ' + mayor + ' · ' + (termEnd - city.elapsed) + 's left' : 'Mayor seat vacant');
    el('elect').hidden = !!mayor || !!ballot;
    text('policy', describe(policy) + ' · Next collection in ' + (fiscalPeriod - city.elapsed % fiscalPeriod) + 's');
    text('revenue', revenue + ' cr');
    text('cost', cost + ' cr');
    text('balance', amount(net));
    text('accounts', statement ? 'Last collection · ' + statement.revenue + ' cr received · ' + statement.spent +
      ' cr spent' + (statement.suspended ? ' · Services paused to protect 100 cr' : '') +
      (statement.parks ? ' · Parks open' : '') + (statement.power ? ' · ' + statement.power.toFixed(1) + ' kWh added' : '')
      : 'Services are paid every minute if 100 cr remains in reserve.');
    const canPropose = mayor?.toLowerCase() === name.toLowerCase() && !ballot && termEnd - city.elapsed >= ballotSeconds;
    el('proposal').hidden = !canPropose;
    const editor = canPropose ? code + termEnd : null;
    if (editor && editor !== previous) {
      el('tax').value = policy.tax;
      el('parks').checked = policy.parks;
      el('backup').checked = policy.power;
    }
    previous = editor;
    estimate();
    el('ballot').hidden = !ballot;
    const current = ballot && code + '-' + ballot.id;
    if (ballot) {
      const voter = voterFor(ballot, name);
      const voted = ballot.votes.some(v => v.voter === voter);
      text('question', (ballot.policy ? describe(ballot.policy) : 'Choose a mayor') + ' · ' + (ballot.due - city.elapsed) + 's left');
      text('electorate', ballot.votes.length + '/' + ballot.electorate.length + ' players voted · ' +
        (!voter ? 'Joined after voting opened' : voted ? 'Vote recorded' : 'Choose once') +
        ballot.votes.map(v => ' · ' + v.voter + ' → ' + v.choice).join(''));
      if (current !== ballotKey) {
        el('options').replaceChildren(...ballot.options.map(choice => {
          const button = document.createElement('button');
          button.onclick = () => send({ type: 'vote', id: ballot.id, choice });
          return button;
        }));
      }
      tally(ballot).forEach(({ option, count }, i) => {
        const button = el('options').children[i];
        button.disabled = !voter || voted;
        button.textContent = option + ' · ' + count;
      });
    }
    ballotKey = current;
    const opinions = (ballot ?? result)?.citizens ?? [];
    text('opinions', opinions.length ? 'Citizen votes · ' + opinions.map(v =>
      v.name + ' ' + (v.yes ? 'Yes' : 'No') + ' (' + v.preference + ')').join(' · ') : '');
    text('result', !ballot && result ? result.outcome + ' · ' +
      result.counts.map(c => c.option + ' ' + c.count + '/' + result.total).join(' · ') : '');
  };
}
