import { defaults, keys, allowance, outlook, reviewPeriod } from './room-logistics.js';
import { goods } from './town/goods.js';

const el = id => document.getElementById(id);
export function setupPurchasing(send) {
  const inputs = {};
  const form = el('purchasing');
  let previous;
  for (const key of keys) {
    const row = document.createElement('div'), title = document.createElement('div');
    const details = document.createElement('span'), reason = document.createElement('span');
    const label = document.createElement('label'), target = document.createElement('input');
    row.className = 'order';
    title.append(goods[key].label, details, reason);
    Object.assign(target, { id: 'target-' + key, type: 'number', min: 0, max: goods[key].capacity, required: true });
    target.setAttribute('aria-label', goods[key].label + ' target');
    label.append('Target', target);
    row.append(title, label);
    el('goods-plan').append(row);
    inputs[key] = { details, reason, target };
  }
  form.onsubmit = event => {
    event.preventDefault();
    const targets = Object.fromEntries(keys.map(k => [k, inputs[k].target.valueAsNumber]));
    send({ type: 'logistics', enabled: el('auto-buy').checked, limit: el('budget-limit').valueAsNumber, targets });
  };
  return (city, id) => {
    const policy = city.logistics ?? defaults;
    const signature = JSON.stringify([id, policy.targets, policy.limit, policy.enabled]);
    if (previous !== signature) {
      el('auto-buy').checked = policy.enabled;
      el('budget-limit').value = policy.limit;
      for (const key of keys) inputs[key].target.value = policy.targets[key];
      previous = signature;
    }
    const funds = allowance(city);
    el('buyer-state').textContent = policy.enabled ?
      funds + ' cr available · Review in ' + (reviewPeriod - city.elapsed % reviewPeriod) + 's' : 'Automatic purchasing off';
    for (const key of keys) {
      const { details, reason } = inputs[key];
      const { inbound, used, made, forecast, need, target } = outlook(city, key);
      details.textContent = city.stock[key] + ' on hand · ' + inbound + ' inbound · ' + made + ' made · ' +
        used + ' used or sold · Forecast ' + forecast;
      const contracts = (city.links ?? []).filter(l => l.contract?.from === l.peer && l.contract.key === key);
      const source = contracts.length ? 'Contract' : 'Market';
      const price = contracts.length ? Math.min(...contracts.map(l => l.contract.total)) : goods[key].buy + city.prices[key];
      const status = !target ? 'Skipped' : !need ? 'Covered' : !policy.enabled ? 'Paused' :
        funds < price ? 'Spending limit or reserve' : contracts.length && contracts.every(l => l.shipment) ?
          'Shipment underway' : source + ' · Short by ' + need;
      reason.textContent = 'Saved target ' + target + ' · ' + status;
    }
  };
}
