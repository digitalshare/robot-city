import { dayLength } from './room-citizens.js';

export const airLimit = 75;
export const batteryCapacity = 30;
export const projects = [
  { id: 'solar', name: 'Solar array', credits: 80, parts: 3, detail: '4 kWh by day, zero at night' },
  { id: 'wind', name: 'Wind turbine', credits: 95, parts: 4, detail: '1 kWh by day, 3 at night' },
  { id: 'battery', name: 'Battery bank', credits: 60, parts: 3, detail: 'Stores up to 30 kWh above 90 on the grid. Releases up to 5 per cycle below 50.' },
  { id: 'filter', name: 'Air scrubber', credits: 70, parts: 2, detail: 'Removes up to 7 pollution per cycle for 1.5 kWh. Protects the last 10 kWh.' },
  { id: 'cleanup', name: 'Cleanup crew', credits: 20, parts: 0, detail: 'Remove up to 30 pollution immediately.' },
];

export function projectError(city, project) {
  if (project.id === 'cleanup') {
    if (!city.environment?.pollution) return 'Air is clear';
  } else if (city.environment?.[project.id]) return 'Installed';
  if (city.credits < project.credits + 100) return 'Keep 100 cr in reserve';
  if (city.stock.parts < project.parts) return 'Need more machine parts';
}

// Each cycle settles the preceding ten seconds of the citizen clock.
export function forecast(city, time) {
  const day = (time - 1) % dayLength < 200;
  const env = city.environment;
  return {
    day,
    solar: env?.solar ? (day ? 4 : 0) : 0,
    wind: env?.wind ? (day ? 1 : 3) : 0,
  };
}
