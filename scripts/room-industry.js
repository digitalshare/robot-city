import { staffed } from '../src/room-education.js';
import { stockLimit } from '../src/town/goods.js';
import { consumeUtilities, serviceUtilities } from './room-utilities.js';
import { plants, upgrade, fundingError, blocked, inventory } from '../src/room-industry.js';
import { record } from '../src/town/economy.js';

export function industryOrder(city, action) {
  const plant = plants.find(p => p.id === action.key);
  if (!plant) return 'Unknown industrial site.';
  const line = city.industry?.plants[plant.id];
  if (action.operation === 'toggle') {
    if (!line || typeof action.enabled !== 'boolean' || action.enabled === line.enabled)
      return 'Invalid production setting.';
    line.enabled = action.enabled;
    record((line.enabled ? 'Resumed ' : 'Paused ') + plant.name, 0, city);
    return;
  }
  if (action.operation !== (line ? 'upgrade' : 'build')) return 'Industrial site changed.';
  const error = fundingError(city, plant);
  if (error) return error;
  const price = line ? upgrade : plant;
  city.stock.parts -= price.parts;
  city.industry ??= { plants: {}, stock: { ore: 0, quartz: 0, alloy: 0 } };
  if (line) line.level++;
  else city.industry.plants[plant.id] = { level: 1, enabled: true, batches: 0 };
  record((line ? 'Upgraded ' : 'Built ') + plant.name, -price.credits, city);
}

export function runIndustry(city) {
  if (city.elapsed % 10) return 0;
  if (city.industry || city.utilities) serviceUtilities(city);
  if (!city.industry) return 0;
  let emissions = 0;
  // Finish goods before refining or mining. New materials are available next cycle.
  const [mine, foundry, works, medical] = plants;
  const factories = city.elapsed % 20 ? [works, medical] : [medical, works];
  for (const stage of [factories, [foundry], [mine]]) {
    // Give both factories a first batch before a second shift can take scarce alloy.
    for (let round = 1; round <= 2; round++) {
      for (const plant of stage) {
        const line = city.industry.plants[plant.id];
        if (!line || line.level < round || blocked(city, plant)) continue;
        for (const [k, n] of Object.entries(plant.inputs)) inventory(city, k)[k] -= n;
        for (const [k, n] of Object.entries(plant.outputs)) inventory(city, k)[k] += n;
        if (stage === factories && staffed(city, 'engineering')) {
          const product = plant === works ? 'parts' : 'medicine';
          if (city.stock[product] < stockLimit(city, product)) city.stock[product]++;
        }
        city.power -= plant.energy;
        city.production += plant.energy;
        consumeUtilities(city.utilities);
        line.batches++;
        emissions += plant.emissions;
      }
    }
  }
  return emissions;
}
