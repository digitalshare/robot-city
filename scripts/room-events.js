import { bookingError, delays, duration, programFor, safetyHold, turnout } from '../src/room-events.js';
import { queueLimit } from '../src/room-transit.js';
import { record } from '../src/town/economy.js';

export function eventOrder(city, action) {
  const program = programFor(action);
  if (!program) return 'Unknown event.';
  if (action.operation === 'cancel') {
    if (city.event?.key !== action.key || city.elapsed >= city.event.start) return 'Booking closed.';
    record('Cancelled ' + program.name, program.cost, city);
    delete city.event;
    return;
  }
  if (action.operation !== 'book' || !delays.includes(action.delay)) return 'Invalid start time.';
  const error = bookingError(city, program);
  if (error) return error;
  city.stock.supplies -= program.supplies;
  city.event = { key: program.id, start: city.elapsed + action.delay, seconds: 0, visitors: 0,
    sales: 0, revenue: 0, held: 0, soldOut: 0 };
  record('Booked ' + program.name, -program.cost, city);
}

export function tickEvent(city) {
  const event = city.event;
  if (!event || city.elapsed < event.start) return false;
  if (safetyHold(city)) {
    event.held++;
    return city.elapsed === event.start;
  }
  const program = programFor(event);
  const wave = event.seconds % 10 === 0;
  if (wave) {
    city.power -= program.power;
    city.production += program.power;
    const guests = turnout(city, program);
    event.visitors += guests;
    event.revenue += guests * program.ticket;
    if (program.id === 'market') {
      const sold = Math.min(city.stock.supplies, Math.ceil(guests / 3));
      city.stock.supplies -= sold;
      event.sales += sold;
      event.revenue += sold * 12;
      if (sold < Math.ceil(guests / 3)) event.soldOut++;
    }
    // Departing visitors join the existing South Pier queue, including its overflow accounting.
    if (city.transit) {
      const total = city.transit.waiting[0] + Math.ceil(guests / 2);
      city.transit.waiting[0] = Math.min(queueLimit, total);
      city.transit.lost += Math.max(0, total - queueLimit);
    }
  }
  if (++event.seconds === duration) {
    record(program.name + ' · ' + event.visitors + ' visitors', event.revenue, city);
    city.lastEvent = { ...event, finished: city.elapsed };
    delete city.event;
    return true;
  }
  return wave;
}
