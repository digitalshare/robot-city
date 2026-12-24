import { bookingError, delays, duration, plaza, programs, programFor, safetyHold, turnout } from './room-events.js';
import { watchPlant } from './room-controls.js';

const el = id => document.getElementById(id);
const text = (id, value) => el(id).textContent = value;

function summary(event) {
  const market = event.key === 'market' ? ' · ' + event.sales + ' supplies sold · ' + event.soldOut + ' stockouts' : '';
  return event.visitors + ' visitors · ' + event.revenue + ' cr gross' + market + ' · ' + event.held + 's on hold';
}

export function setupEvents(send) {
  const delay = el('event-delay');
  for (const seconds of delays) delay.add(new Option('In ' + seconds + 's', seconds));
  el('event-camera').onclick = () => watchPlant(plaza.id);
  el('event-progress').max = duration;
  const cards = programs.map(program => {
    const card = document.createElement('div'), title = document.createElement('h3');
    const info = document.createElement('p'), forecast = document.createElement('p');
    const button = document.createElement('button');
    card.style.setProperty('--accent', program.color);
    title.textContent = program.name;
    info.textContent = program.ticket + ' cr per visitor · ' + program.power + ' kWh per wave';
    button.textContent = 'Book · ' + program.cost + ' cr + ' + program.supplies + ' supplies';
    button.id = 'book-' + program.id;
    button.onclick = () => send({ type: 'event', key: program.id, operation: 'book', delay: Number(delay.value) });
    card.append(title, info, forecast, button);
    el('programs').append(card);
    return { program, forecast, button };
  });
  return city => {
    const event = city.event, last = city.lastEvent;
    const pending = event && city.elapsed < event.start;
    const hold = event && !pending && safetyHold(city);
    const program = programFor(event);
    el('event-picker').hidden = !!event;
    el('event-live').hidden = !event;
    text('event-title', program?.name ?? 'Festival Plaza');
    text('event-state', !event ? 'Open for bookings' : pending ? 'Starts in ' + (event.start - city.elapsed) + 's' :
      hold ? 'On hold · ' + hold : 'Live · ' + (duration - event.seconds) + 's left');
    el('event-state').classList.toggle('held', !!hold);
    if (event) {
      el('event-progress').value = event.seconds;
      text('event-sales', summary(event));
      text('event-guide', pending ? 'Cancel before opening to recover credits. Setup supplies are already spent.' :
        hold ? 'The event resumes automatically when conditions are safe.' :
          'Revenue goes to the treasury at closing. Each group of visitors adds to South Pier bus demand.');
      el('cancel-event').hidden = !pending;
      el('cancel-event').onclick = () => send({ type: 'event', key: event.key, operation: 'cancel' });
    } else {
      for (const { program, forecast, button } of cards) {
        const error = bookingError(city, program);
        button.disabled = !!error;
        forecast.textContent = error ?? 'Expected per wave · ' + turnout(city, program) + ' visitors';
      }
    }
    text('event-report', last ? 'Last event · ' + programFor(last).name + ' · ' + summary(last) + ' · ' +
      (last.revenue - programFor(last).cost) + ' cr after booking fee' : '');
  };
}
