export const routes = [
  { key: 'east', name: 'East express', interval: 15, seconds: 20, side: 1 },
  { key: 'west', name: 'West passage', interval: 30, seconds: 35, side: -1 },
];

export function schedule(route, now) {
  const period = route.interval * 1000;
  const depart = (Math.floor(now / period) + 1) * period;
  return { depart, arrive: depart + route.seconds * 1000 };
}

export function voyage(ship, now) {
  const waiting = now < ship.depart;
  const progress = Math.min(1, Math.max(0, (now - ship.depart) / (ship.arrive - ship.depart)));
  const seconds = Math.max(0, Math.ceil(((waiting ? ship.depart : ship.arrive) - now) / 1000));
  return { progress, status: waiting ? 'Departs in ' + seconds + 's' :
    seconds ? 'Arrives in ' + seconds + 's' : 'Unloading' };
}
