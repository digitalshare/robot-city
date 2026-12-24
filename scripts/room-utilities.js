import { capacities, facilities, newUtilities, residentDemand, utilityError } from '../src/room-utilities.js';
import { record } from '../src/town/economy.js';
import { stockLimit } from '../src/town/goods.js';

export function utilityOrder(city, action) {
  const facility = facilities.find(f => f.id === action.key);
  if (!facility) return 'Unknown utility.';
  const error = utilityError(city, facility);
  if (error) return error;
  const u = city.utilities ??= newUtilities();
  u.installed[facility.id] = true;
  city.stock.parts -= facility.parts;
  record('Built ' + facility.name, -facility.credits, city);
}

function draw(city, energy) {
  if (city.power < 10 + energy) return false;
  city.power -= energy;
  city.production += energy;
  return true;
}

export function serviceUtilities(city) {
  const u = city.utilities ??= newUtilities();
  const last = u.last = { pumped: 0, treated: 0, recycled: 0, batches: 0, discarded: 0 };
  // Basic service always covers up to nine residents, even during an outage.
  u.water = Math.min(capacities.water, u.water + 4);
  u.wastewater = Math.max(0, u.wastewater - 4);
  const homes = residentDemand(city);
  u.water -= homes;
  u.wastewater += homes;

  if (u.installed.pump && u.water < 12 && draw(city, 1)) {
    u.water += 7;
    last.pumped = 7;
  }
  if (u.installed.treatment && u.wastewater >= 12 && draw(city, 1)) {
    u.wastewater -= 7;
    last.treated = 7;
  }
  if (u.installed.recycler && city.productionEnabled) {
    while (last.recycled < 2 && u.scrap >= 4 && city.stock.parts < stockLimit(city, 'parts') && draw(city, 0.5)) {
      u.scrap -= 4;
      city.stock.parts++;
      last.recycled++;
    }
  }
}

export function consumeUtilities(u) {
  u.water--;
  u.wastewater++;
  u.last.batches++;
  if (u.scrap < capacities.scrap) u.scrap++;
  else u.last.discarded++;
}
