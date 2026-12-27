import { safetyEffect } from './room-safety.js';
import { staffed } from './room-education.js';
import { airLimit } from './room-environment.js';
import { safetyHold } from './room-events.js';
import { congested } from './room-transit.js';

export const stay = 60, checkIn = 30;
export const coast = [
  { id: 'bay', name: 'Bay Hotel', pos: [80, 28], rooms: 6, cost: 100, parts: 3, color: '#ffbd70' },
  { id: 'reef', name: 'Reef Aquarium', pos: [72, 40], fee: 2, cost: 80, parts: 3, color: '#56d5fa' },
  { id: 'spire', name: 'Sky Tower', pos: [64, 52], fee: 3, cost: 110, parts: 4, color: '#cb9cff' },
  { id: 'palm', name: 'Palm Suites', pos: [56, 64], rooms: 10, cost: 150, parts: 5, color: '#70dfae' },
].map(site => ({ ...site, footprint: 5 }));
export const tours = [
  { id: 'rest', name: 'Hotel stay', stops: [] },
  { id: 'marine', name: 'Reef walk', stops: ['reef'] },
  { id: 'sky', name: 'Skyline walk', stops: ['spire'] },
  { id: 'both', name: 'Full promenade', stops: ['reef', 'spire'] },
];
export const tourFor = id => tours.find(route => route.id === id);
export const siteFor = id => coast.find(site => site.id === id);
export const occupied = t => t?.groups.reduce((sum, group) => sum + group.count, 0) ?? 0;
export const capacity = t => coast.reduce((sum, site) => sum + (t?.built[site.id] ? site.rooms ?? 0 : 0), 0);
export const rate = route => route.stops.reduce((sum, id) => sum + siteFor(id).fee, 5);

export function buildingError(city, site) {
  if (city.tourism?.built[site.id]) return 'Open';
  if (!site.rooms && !capacity(city.tourism)) return 'Build a hotel first';
  if (city.credits < site.cost + 100) return 'Keep 100 cr in reserve';
  if (city.stock.parts < site.parts) return 'Need more machine parts';
}

export function conditions(city) {
  const pollution = city.environment?.pollution ?? 0;
  const service = Object.values(city.transit?.buses ?? {}).filter(b => b.enabled && !b.lowPower).length;
  const busy = !!city.transit && congested(city.transit);
  const festival = !!city.event?.seconds && !safetyHold(city);
  const hold = city.incident ? 'Emergency response' : pollution >= airLimit ? 'Unsafe air' :
    city.power < 10.5 ? 'Low power' : !city.stock.supplies ? 'No supplies' : null;
  const attractions = coast.filter(site => site.fee && city.tourism?.built[site.id]).length;
  const reputation = (city.tourism?.last?.rating ?? 70) >= 85 ? 1 : 0;
  const safety = safetyEffect(city);
  const demand = Math.max(0, 2 + safety + attractions + service + reputation + (festival ? 3 : 0) -
    (busy ? 2 : 0) - Math.floor(pollution / 25));
  const comfort = 65 + safety * 8 + (staffed(city, 'hospitality') ? 10 : 0) + service * 5 + (festival ? 10 : 0) - Math.floor(pollution / 2) -
    (busy ? 15 : 0) - (hold ? 25 : 0);
  return { hold, demand, comfort, service, busy, festival, pollution };
}

export const tourKey = group => 'tour-' + group.start;

// Sightseeing groups meet halfway between the hotels. Stop for ten seconds at each attraction.
export function itinerary(group, elapsed) {
  const route = tourFor(group.route);
  const age = Math.max(0, Math.min(stay, elapsed - group.start));
  const center = 1.5;
  const stops = route.stops.map(id => coast.findIndex(site => site.id === id));
  const travel = (stay - 10 * stops.length) / (stops.length + 1);
  let time = age, from = center;
  for (const stop of stops) {
    if (time < travel) return { index: from + (stop - from) * time / travel, label: 'To ' + coast[stop].name };
    time -= travel;
    if (time < 10) return { index: stop, label: coast[stop].name };
    time -= 10;
    from = stop;
  }
  return { index: from + (center - from) * time / travel, label: stops.length ? 'Returning to reception' : 'Hotel stay' };
}
