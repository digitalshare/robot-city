import { calls, duration, responseError } from '../src/room-rescue.js';
import { record } from '../src/town/economy.js';

export function rescue(city, action, name, role, player) {
  const call = calls.find(c => c.site === action.site);
  if (!call) return 'Unknown emergency.';
  if (action.type === 'dispatch') {
    if (role !== 'Dispatcher') return 'Choose Dispatcher first.';
    if (city.incident) return 'Finish the active call first.';
    if (city.elapsed < city.nextCall) return 'City crews are regrouping.';
    city.incident = { site: call.site, due: city.elapsed + duration, first: null };
    record(call.title + ' reported', 0, city);
    return;
  }
  const error = responseError(city, call, role, name, player);
  if (error) return error;
  const { first } = city.incident;
  const task = call.tasks[first ? 1 : 0];
  city.stock[task.key] -= task.units;
  if (!first) {
    city.incident.first = name;
    record(call.title + ' · ' + task.action, 0, city);
  } else {
    finish(city, call, name);
  }
}

function finish(city, call, responder) {
  const { first } = city.incident;
  city.lastCall = { site: call.site, first, responder, time: city.elapsed };
  city.incident = null;
  city.nextCall = city.elapsed + 30;
  record(call.title + (responder ? ' resolved' : ' · city crews took over'), responder ? call.reward : 0, city);
}

export function expireCall(city) {
  if (!city.incident || city.elapsed < city.incident.due) return false;
  finish(city, calls.find(c => c.site === city.incident.site), null);
  return true;
}
