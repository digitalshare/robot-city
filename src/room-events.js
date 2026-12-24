import { airLimit } from './room-environment.js';
import { congested } from './room-transit.js';

export const plaza = { id: 'festival-plaza', name: 'Festival Plaza', pos: [-15, 40], footprint: 9 };
export const duration = 60;
export const delays = [10, 30, 60];
export const programs = [
  { id: 'lantern', name: 'Lantern festival', color: '#ffad57', cost: 60, supplies: 4, power: 0.5, guests: 6, ticket: 3 },
  { id: 'concert', name: 'Neon concert', color: '#cf9bff', cost: 90, supplies: 3, power: 2, guests: 5, ticket: 5 },
  { id: 'cup', name: 'Robot cup', color: '#60e1bc', cost: 75, supplies: 5, power: 1, guests: 7, ticket: 3 },
  { id: 'market', name: 'Makers market', color: '#73ceff', cost: 30, supplies: 2, power: 0.5, guests: 4, ticket: 1 },
];
export const programFor = event => programs.find(p => p.id === event?.key);

export function bookingError(city, program) {
  if (city.event) return 'Plaza booked';
  if (city.credits < program.cost + 100) return 'Keep 100 cr in reserve';
  if (city.stock.supplies < program.supplies) return 'Need more supplies';
}

export function safetyHold(city) {
  if (city.incident) return 'Emergency response';
  if (city.environment?.pollution >= airLimit) return 'Unsafe air';
  if (city.power < 10 + programFor(city.event).power) return 'Low power';
}

export function turnout(city, program) {
  const lines = Object.values(city.transit?.buses ?? {}).filter(b => b.enabled && !b.lowPower).length;
  const extra = Math.floor((city.citizens?.length ?? 3) / 3);
  const traffic = city.transit && congested(city.transit) ? 2 : 0;
  return Math.max(1, program.guests + extra + lines - traffic);
}
