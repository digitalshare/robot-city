import { districts, districtFor, drain, patrols, powered, safetyError, stationFor } from '../src/room-safety.js';
import { record } from '../src/town/economy.js';

function report(city, district) {
  const state = city.safety;
  const id = ++state.serial;
  state.cases[district.id] = { id, due: city.elapsed + 60, remaining: 15 };
  record('Case #' + id + ' · ' + district.incident, 0, city);
}

export function safetyOrder(city, action) {
  const error = safetyError(city, action);
  if (error) return error;
  const { key, station, district } = action;
  const state = city.safety ??= {
    units: {}, cases: {}, programs: [], cooldown: {}, serial: 0, resolved: 0, missed: 0,
    prevented: 0, penalty: 0, next: city.elapsed + 90, turn: 0,
  };
  const area = districtFor(district);
  switch (key) {
    case 'open':
      state.units[station] = null;
      city.stock.parts -= 4;
      record('Opened ' + stationFor(station).name, -120, city);
      break;
    case 'assign':
      state.units[station] = district;
      record(stationFor(station).name + ' · ' + (area?.name ?? 'Standby'), 0, city);
      break;
    case 'program':
      state.programs.push(district);
      record('Funded ' + area.program, -60, city);
      break;
    case 'report':
      report(city, area);
      break;
    case 'investigate':
      state.cases[district].investigating = true;
      record('Investigating case #' + action.caseId, 0, city);
      break;
  }
}

export function tickSafety(city) {
  const state = city.safety;
  if (!state) return false;
  const active = powered(city);
  if (active && drain(state)) city.power = Math.round((city.power - drain(state)) * 1000) / 1000;
  let changed = false;
  if (city.elapsed % 30 === 0 && !Object.keys(state.cases).length) state.penalty = Math.max(0, state.penalty - 5);
  for (const [key, item] of Object.entries(state.cases)) {
    if (active && item.investigating) item.remaining--;
    if (item.remaining && city.elapsed < item.due) continue;
    const loss = item.remaining ? Math.min(30, Math.max(0, city.credits - 100)) : 0;
    if (item.remaining) {
      state.missed++;
      state.penalty = Math.min(40, state.penalty + 20);
    } else state.resolved++;
    record('Case #' + item.id + (item.remaining ? ' expired' : ' resolved'), -loss, city);
    delete state.cases[key];
    state.cooldown[key] = city.elapsed + 30;
    changed = true;
  }
  if (city.elapsed >= state.next) {
    const area = districts[state.turn];
    state.turn = (state.turn + 1) % districts.length;
    state.next += 90;
    if (!state.cases[area.id] && !(state.cooldown[area.id] > city.elapsed)) {
      if (active && patrols(state).includes(area.id) && state.programs.includes(area.id)) {
        state.prevented++;
        record('Prevented ' + area.incident, 0, city);
      } else report(city, area);
    }
    changed = true;
  }
  return changed;
}
