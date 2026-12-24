export const stops = ['South Pier', 'East Works', 'University', 'West Homes'];
export const lines = [
  { id: 'coral', name: 'Coral line', color: '#ff9068', direction: 1, start: 0 },
  { id: 'aqua', name: 'Aqua line', color: '#54dbef', direction: -1, start: 2 },
];
export const leg = 24, fare = 2, queueLimit = 24;
export const seats = bus => bus.upgraded ? 16 : 8;
export const stationAngle = index => Math.PI / 9 + index * Math.PI / 2;
export const station = (line, bus, offset = 0) =>
  (line.start + line.direction * ((Math.floor(bus.distance / leg) + offset) % stops.length) + stops.length) % stops.length;

export function transitStatus(line, bus) {
  if (!bus) return 'Not in service';
  if (!bus.enabled) return 'Paused';
  if (bus.distance % leg) return 'To ' + stops[station(line, bus, 1)];
  return stops[station(line, bus)] + (bus.lowPower ? ' · Waiting for power' : ' · Boarding');
}

export function transitError(city, bus) {
  if (bus?.upgraded) return 'Fully upgraded';
  if (city.credits < 100 + (bus ? 70 : 120)) return 'Keep 100 cr in reserve';
  if (city.stock.parts < (bus ? 3 : 5)) return 'Need more machine parts';
}

export const waiting = network => network.waiting.reduce((sum, n) => sum + n, 0);
export const congested = network => waiting(network) >= 32;
