import { transit as state, dispatch, point, radius, ahead } from '../town/transit.js';

const el = (id) => document.getElementById('tr-' + id);
function draw() {
  const ctx = el('map').getContext('2d');
  ctx.setTransform(2, 0, 0, 2, 310, 260);
  ctx.clearRect(-155, -130, 310, 260);
  function dot(x, z, r, color) {
    ctx.beginPath();
    ctx.arc(x, z, r, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  }
  function label(title, x, z, size, color) {
    ctx.font = '600 ' + size + 'px system-ui';
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.fillText(title, x, z);
  }
  dot(0, 0, 97, '#39536e');
  dot(0, 0, 80, '#10273e');
  const waiting = state.stops.reduce((n, s) => n + s.waiting, 0);
  label(waiting, 0, 3, 26, '#ffffff');
  label('waiting', 0, 21, 12, '#a4c0d5');
  for (const stop of state.stops) {
    const { x, z } = point(stop.s, 93);
    dot(x, z, 7, '#7796ac');
    dot(x, z, 5, '#10273e');
    label(stop.name, x * 1.29, z * 1.22 + 4, 12, '#daedff');
  }
  for (const l of state.signals) {
    const { x, z } = point(l.s, 108);
    dot(x, z, 7, '#54738f');
    dot(x, z, 6, '#071b31');
    dot(x, z, 4, { green: '#57ec94', red: '#ff645f', amber: '#ffb344' }[l.phase]);
  }
  for (const v of state.fleet) {
    const { x, z } = point(v.s, 93);
    const bus = v.kind === 'Bus';
    dot(x, z, bus ? 7 : 4, '#10273e');
    dot(x, z, bus ? 5 : 3, bus ? '#5ffadb' : '#daedff');
  }
  const { x, z } = point(state.rescue.s, 82);
  label('◆', x, z + 5, 16, '#ff947d');
}
export function initTransport(api, close) {
  const buses = state.fleet.filter((v) => v.kind === 'Bus');
  function visit(target) {
    const { x, z } = point(target.s, target === state.rescue ? radius - 3 : radius);
    close();
    api.visitRoad(x, z);
  }
  function button(id, target) {
    const b = document.createElement('button');
    b.onclick = () => visit(target);
    el(id).append(b);
    return b;
  }
  const busButtons = buses.map((v) => button('buses', v));
  const stopButtons = state.stops.map((s) => button('stops', s));
  function refresh() {
    const text = (id, value) => (el(id).textContent = value);
    text('trips', state.delivered);
    text('riders', buses.reduce((n, b) => n + b.riders, 0) + ' of 24 seats occupied');
    text(
      'speed',
      ((3.6 * state.fleet.reduce((sum, v) => sum + v.speed, 0)) / state.fleet.length).toFixed(1) + ' km/h',
    );
    text(
      'queue',
      state.fleet.filter((v) => v.reason === 'Queue').length +
        ' queued · ' +
        state.signals.filter((l) => l.phase === 'red').length +
        ' red lights',
    );
    text('energy', state.energy.toFixed(2) + ' kWh');
    buses.forEach((v, i) => {
      const stop = state.stops.reduce((a, b) => (ahead(v.s, a.s) < ahead(v.s, b.s) ? a : b));
      busButtons[i].textContent =
        'Bus ' +
        (i + 1) +
        ' · ' +
        (v.reason || '→ ' + stop.name) +
        ' · ' +
        v.riders +
        '/12 · ' +
        Math.round(v.battery) +
        '%';
    });
    state.stops.forEach((s, i) => (stopButtons[i].textContent = s.name + ' · ' + s.waiting + ' waiting'));
    text(
      'response',
      (state.call?.job ? 'Facility repair · ' : '') +
      (state.call ? (state.call.service ? 'On scene' : 'Responding') : 'On standby') +
        ' · ' +
        state.responses +
        ' resolved',
    );
    el('call').disabled = !!state.call;
    draw();
  }
  el('call').onclick = () => {
    dispatch(state);
    refresh();
  };
  el('visit').onclick = () => visit(state.rescue);
  setInterval(() => {
    if (!document.getElementById('transport-panel').classList.contains('hidden')) refresh();
  }, 250);
  return refresh;
}
