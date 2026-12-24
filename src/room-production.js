import { staffed } from './room-education.js';
import { bins, plants, upgrade, recipe, fundingError, blocked } from './room-industry.js';
import { watchPlant } from './room-controls.js';

const el = id => document.getElementById(id);
const node = (tag, text) => {
  const item = document.createElement(tag);
  if (text) item.textContent = text;
  return item;
};

export function setupProduction(send) {
  const meters = Object.entries(bins).map(([key, capacity]) => {
    const wrapper = node('div'), value = node('strong'), meter = node('progress');
    meter.max = capacity;
    meter.setAttribute('aria-label', key);
    wrapper.append(node('small', key.toUpperCase()), value, meter);
    el('materials').append(wrapper);
    return { key, value, meter };
  });
  const cards = plants.map((plant, i) => {
    const card = node('div'), status = node('strong'), details = node('p');
    const header = node('div'), buttons = node('div');
    header.className = buttons.className = 'row';
    card.style.setProperty('--accent', plant.color);
    const inspect = node('button', 'View in 3D');
    inspect.onclick = () => watchPlant(plant.id);
    header.append(node('small', '0' + (i + 1) + ' / ' + (i < 2 ? 'WEST' : 'EAST')), inspect);
    const inputs = recipe(plant.inputs);
    const formula = node('p', (inputs ? inputs + ' → ' : 'Extracts ') + recipe(plant.outputs));
    const toggle = node('button'), fund = node('button');
    fund.id = 'fund-' + plant.id;
    toggle.id = 'toggle-' + plant.id;
    buttons.append(fund, toggle);
    card.append(header, node('h3', plant.name), formula, details, status, buttons);
    el('plants').append(card);
    return { plant, details, status, toggle, fund };
  });
  return city => {
    el('next-batch').textContent = city.productionEnabled ? 'Next cycle in ' + (10 - city.elapsed % 10) + 's' : 'Production paused';
    for (const { key, value, meter } of meters) {
      meter.value = city.industry?.stock[key] ?? 0;
      value.textContent = meter.value + ' / ' + meter.max;
    }
    for (const { plant, details, status, toggle, fund } of cards) {
      const line = city.industry?.plants[plant.id];
      const level = line?.level ?? 0;
      const price = level ? upgrade : plant;
      const error = fundingError(city, plant);
      const state = blocked(city, plant);
      details.textContent = plant.energy + ' kWh + ' + plant.emissions + ' pollution per batch · ' +
        (line ? 'Level ' + level + ' · ' + line.batches + (line.batches === 1 ? ' batch made' : ' batches made') : 'One batch per cycle');
      const ready = ['works', 'medical'].includes(plant.id) && staffed(city, 'engineering') ? 'Ready · Engineer bonus if space allows' : 'Ready';
      status.textContent = (state ?? ready) + (error && level < 2 ? ' · ' + error : '');
      fund.disabled = !!error;
      fund.textContent = level === 2 ? 'Fully upgraded' :
        (line ? 'Upgrade' : 'Build') + ' · ' + price.credits + ' cr + ' + price.parts + ' parts';
      const order = { type: 'industry', key: plant.id };
      fund.onclick = () => send({ ...order, operation: line ? 'upgrade' : 'build' });
      toggle.hidden = !line;
      toggle.textContent = line?.enabled ? 'Pause' : 'Resume';
      toggle.onclick = () => send({ ...order, operation: 'toggle', enabled: !line.enabled });
    }
  };
}
