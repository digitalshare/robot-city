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

export const platformRadius = 64.6;
export const boardingRange = 7;
export function nearestStop(player) {
  return stops.map((name, index) => {
    const a = stationAngle(index);
    const dx = platformRadius * Math.sin(a) - player.x, dz = platformRadius * Math.cos(a) - player.z;
    const turn = Math.atan2(dx, dz) - player.yaw;
    return { index, name, distance: Math.hypot(dx, dz), turn: Math.atan2(Math.sin(turn), Math.cos(turn)) };
  }).sort((a, b) => a.distance - b.distance)[0];
}

export function rideError(city, player, key, from, to) {
  if (!player) return 'Enter the streets first.';
  if (player.trip) return 'Already travelling.';
  if (player.drive) return 'Exit drive to board.';
  if (!lines.some(l => l.id === key) || !city.transit?.buses[key]?.enabled) return 'Line unavailable.';
  const stop = nearestStop(player);
  if (stop.index !== from || stop.distance > boardingRange) return 'Move closer to the station.';
  if (!Number.isInteger(to) || to < 0 || to >= stops.length || to === from) return 'Choose a different destination.';
}

export function aboard(city, key) {
  return (city.citizens ?? []).filter(bot => bot.commute?.line === key).length;
}
