import { batteryCapacity, projects, projectError, forecast } from '../src/room-environment.js';
import { powerCapacity, record } from '../src/town/economy.js';
import { runIndustry } from './room-industry.js';

function environment(city) {
  return city.environment ??= { pollution: 0, charge: 0 };
}

export function environmentOrder(city, action) {
  const project = projects.find(p => p.id === action.key);
  if (!project) return 'Unknown environmental project.';
  const error = projectError(city, project);
  if (error) return error;
  const env = environment(city);
  const cleanup = project.id === 'cleanup';
  if (cleanup) env.pollution = Math.max(0, env.pollution - 30);
  else env[project.id] = true;
  city.stock.parts -= project.parts;
  record((cleanup ? 'Hired ' : 'Installed ') + project.name, -project.credits, city);
}

export function runEnvironment(city) {
  if (city.elapsed % 10 || (!city.environment && !city.industry && !city.utilities)) return;
  const env = environment(city);
  const { solar, wind } = forecast(city, city.elapsed);
  // Route surplus to storage before curtailment. Battery transfers are not generation.
  const available = city.power + solar + wind;
  const stored = env.battery ? Math.min(batteryCapacity - env.charge, Math.max(0, available - 90)) : 0;
  const released = Math.min(5, env.charge, Math.max(0, 50 - available));
  const spilled = Math.max(0, available - stored - powerCapacity);
  env.charge += stored - released;
  city.power = available - stored - spilled + released;
  city.generated += solar + wind - spilled;

  const emissions = runIndustry(city);
  const pollution = env.pollution + emissions;
  const natural = Math.min(1, pollution);
  const filtered = env.filter && city.power >= 11.5 ? Math.min(7, pollution - natural) : 0;
  if (filtered) {
    city.power -= 1.5;
    city.production += 1.5;
  }
  env.pollution = Math.min(100, pollution - natural - filtered);
  env.last = { solar, wind, stored, released, spilled, emissions, natural, filtered };
}
