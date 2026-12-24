import { serviceBlock } from './room-utilities.js';
import { airLimit } from './room-environment.js';
import { goods, stockLimit } from './town/goods.js';

export const bins = { ore: 40, quartz: 20, alloy: 20 };
export const upgrade = { credits: 75, parts: 4 };
export const plants = [
  { id: 'mine', emissions: 3, name: 'Mineral mine', pos: [-42, 69], footprint: 5, color: '#ffbd66',
    credits: 80, parts: 2, energy: 0.5, inputs: {}, outputs: { ore: 4, quartz: 2 } },
  { id: 'foundry', emissions: 3, name: 'Alloy foundry', pos: [-31, 69], footprint: 5, color: '#ff8466',
    credits: 100, parts: 3, energy: 1, inputs: { ore: 4, quartz: 2 }, outputs: { alloy: 2 } },
  { id: 'works', emissions: 1, name: 'Machine shop', pos: [31, 69], footprint: 5, color: '#72ccff',
    credits: 120, parts: 4, energy: 0.5, inputs: { alloy: 1, supplies: 1 }, outputs: { parts: 3 } },
  { id: 'medical', emissions: 1, name: 'Medical equipment plant', pos: [42, 69], footprint: 5, color: '#76edce',
    credits: 120, parts: 4, energy: 0.5, inputs: { alloy: 1, supplies: 1 }, outputs: { medicine: 2 } },
];

export const material = key => goods[key]?.label.toLowerCase() ?? key;
export const recipe = items => Object.entries(items).map(([k, n]) => n + ' ' + (k === 'supplies' && n === 1 ? 'supply' : material(k))).join(' + ');
export const inventory = (city, key) => Object.hasOwn(bins, key) ? city.industry.stock : city.stock;

export function fundingError(city, plant) {
  const level = city.industry?.plants[plant.id]?.level ?? 0;
  if (level >= 2) return 'Fully upgraded';
  const price = level ? upgrade : plant;
  if (city.credits < price.credits + 100) return 'Keep 100 cr in reserve';
  if (city.stock.parts < price.parts) return 'Need more machine parts';
}

export function blocked(city, plant) {
  const line = city.industry?.plants[plant.id];
  if (!line) return 'Unbuilt';
  if (!line.enabled || !city.productionEnabled) return 'Paused';
  if (city.incident?.site === 'factory') return 'Factory fire';
  if (city.incident?.site === 'sports' && plant.id === 'medical') return 'Medical emergency';
  if (city.environment?.pollution >= airLimit) return 'Poor air · clean up or wait';
  const shortage = serviceBlock(city.utilities);
  if (shortage) return shortage;
  if (city.power < 10 + plant.energy) return 'Low power';
  for (const [key, count] of Object.entries(plant.inputs)) {
    if (inventory(city, key)[key] < count) return 'Waiting for ' + material(key);
  }
  for (const [key, count] of Object.entries(plant.outputs)) {
    const space = (bins[key] ?? stockLimit(city, key)) - inventory(city, key)[key];
    if (space < count) return 'No room for ' + material(key);
  }
}
