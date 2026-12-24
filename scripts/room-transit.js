import { aboard, lines, stops, station, seats, fare, leg, queueLimit, congested, transitError } from '../src/room-transit.js';
import { record } from '../src/town/economy.js';

export function transitOrder(city, action) {
  const line = lines.find(l => l.id === action.key);
  if (!line) return 'Unknown transit line.';
  const bus = city.transit?.buses[line.id];
  if (action.operation === 'toggle') {
    if (!bus || typeof action.enabled !== 'boolean' || bus.enabled === action.enabled) return 'Invalid service setting.';
    bus.enabled = action.enabled;
    record((bus.enabled ? 'Resumed ' : 'Paused ') + line.name, 0, city);
    return;
  }
  if (action.operation !== (bus ? 'upgrade' : 'open')) return 'Service changed.';
  const error = transitError(city, bus);
  if (error) return error;
  const network = city.transit ??= { waiting: stops.map(() => 3), buses: {}, lost: 0 };
  if (bus) bus.upgraded = true;
  else network.buses[line.id] = { distance: 0, dwell: 2, riders: 0, delivered: 0, enabled: true };
  city.stock.parts -= bus ? 3 : 5;
  record((bus ? 'Expanded ' : 'Opened ') + line.name, bus ? -70 : -120, city);
}

function arrivals(city, network) {
  const residents = city.citizens?.length ?? 3;
  const works = Object.keys(city.industry?.plants ?? {}).length;
  const growth = city.elapsed % 20 === 0;
  const demand = [1 + Number(growth && residents > 6), 1 + (growth ? Math.ceil(works / 2) : 0),
    1, 1 + (growth ? Math.ceil((residents - 3) / 3) : 0)];
  network.waiting.forEach((count, i) => {
    const total = count + demand[i];
    network.lost += Math.max(0, total - queueLimit);
    network.waiting[i] = Math.min(queueLimit, total);
  });
}

export function tickTransit(city, trips = []) {
  const network = city.transit;
  if (!network) return false;
  if (city.elapsed % 10 === 0) arrivals(city, network);
  // Both lanes see the same traffic conditions during this second.
  const speed = congested(network) ? 1 : 2;
  let changed = false;
  for (const line of lines) {
    const bus = network.buses[line.id];
    if (!bus?.enabled) continue;
    if (bus.dwell > 0 && --bus.dwell > 0) continue;
    if (bus.distance % leg === 0) {
      bus.lowPower = city.power < 10.5;
      if (bus.lowPower) continue;
      const index = station(line, bus);
      let free = seats(bus) - aboard(city, line.id) - trips.filter(t => t.key === line.id && t.aboard).length;
      for (const trip of trips) {
        if (!free || trip.aboard || trip.key !== line.id || trip.from !== index) continue;
        trip.aboard = true;
        free--;
      }
      if (index === 0) {
        for (const bot of city.citizens ?? []) {
          if (!free || !bot.commute?.waiting) continue;
          bot.commute = { line: line.id };
          bot.activity = 'Riding ' + line.name + ' to East Works';
          free--;
        }
      }
      bus.riders = Math.min(free, network.waiting[index]);
      network.waiting[index] -= bus.riders;
      city.power -= 0.5;
      city.charging += 0.5;
      changed = true;
    }
    // A change of speed mid-leg must never skip a platform.
    bus.distance += Math.min(speed, leg - bus.distance % leg);
    if (bus.distance % leg !== 0) continue;
    bus.dwell = 2;
    const stop = station(line, bus);
    for (const trip of trips) {
      if (trip.aboard && trip.key === line.id && trip.to === stop) trip.arrived = true;
    }
    for (const bot of city.citizens ?? []) {
      if (bot.commute?.line !== line.id) continue;
      bot.bearing = 20 + stop * 90;
      if (stop === 1) {
        delete bot.commute;
        bot.activity = 'Arrived at East Works';
        bot.arrived = city.elapsed;
      }
    }
    if (bus.riders) {
      bus.delivered += bus.riders;
      record(line.name + ' fares · ' + stops[station(line, bus)], bus.riders * fare, city);
      bus.riders = 0;
      changed = true;
    }
  }
  return changed;
}
