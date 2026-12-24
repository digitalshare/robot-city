import { campuses, programs, campusFor, campusError, careerError, course, enrolled, nextDiscovery, studyError } from './room-education.js';
import { technologies, cost } from './town/research.js';
import { watchPlant } from './room-controls.js';

const el = id => document.getElementById(id);
const text = (id, value) => el(id).textContent = value;
function node(tag, label) {
  const item = document.createElement(tag);
  if (label) item.textContent = label;
  return item;
}

export function setupEducation(send) {
  const order = action => send({ type: 'education', ...action });
  const roster = el('student');
  const schools = campuses.map(campus => {
    const card = node('div'), status = node('p'), build = node('button'), inspect = node('button', 'View in 3D');
    build.id = 'build-' + campus.id;
    build.onclick = () => order({ operation: 'build', key: campus.id });
    inspect.id = 'visit-' + campus.id;
    inspect.onclick = () => watchPlant(campus.id);
    card.append(node('h3', campus.name), status, build, inspect);
    el('campuses').append(card);
    return { campus, build, status };
  });
  const courses = programs.map(program => {
    const row = node('div'), info = node('div'), detail = node('span'), action = node('button');
    row.className = 'order';
    info.append(program.title, node('span', campusFor(program.campus).name + ' · ' + program.duration + 's · ' + program.benefit), detail);
    action.id = 'study-' + program.id;
    row.append(info, action);
    el('courses').append(row);
    return { program, detail, action };
  });
  function render(city) {
    const selection = roster.value;
    if (roster.options.length !== city.citizens.length) {
      roster.replaceChildren(...city.citizens.map(bot => new Option(bot.name, bot.name)));
      if (city.citizens.some(bot => bot.name === selection)) roster.value = selection;
    }
    city.citizens.forEach((bot, i) => {
      const label = bot.name + (bot.study ? ' · Student' : bot.career ? ' · ' + course(bot.career).role : '');
      if (roster.options[i].text !== label) roster.options[i].text = label;
    });
    const bot = city.citizens.find(b => b.name === roster.value);
    roster.onchange = () => render(city);
    for (const { campus, build, status } of schools) {
      const error = campusError(city, campus);
      build.disabled = !!error;
      build.textContent = error === 'Open' ? 'Open' : 'Build · ' + campus.cost + ' cr + ' + campus.parts + ' parts';
      status.textContent = error === 'Open' ? enrolled(city, campus.id) + ' / ' + campus.seats + ' enrolled' : error || 'Available site';
    }
    text('student-state', bot.activity + (bot.study ? ' · ' + bot.study.remaining + 's of class left' : ''));
    text('qualifications', 'Qualifications · ' + (bot.qualifications?.map(id => course(id).title).join(', ') || 'None yet'));
    for (const { program, detail, action } of courses) {
      const qualified = bot.qualifications?.includes(program.id);
      const release = bot.career === program.id;
      const hire = qualified && !!program.role;
      const reason = release ? '' : hire ? careerError(city, bot, program) : studyError(city, bot, program);
      const worker = city.citizens.find(b => b.career === program.id);
      detail.textContent = worker ? worker.name + ' · ' + worker.activity : reason || (hire ? 'Post available' : '');
      action.disabled = !!reason;
      action.textContent = release ? 'Return to regular job' : hire ? 'Hire as ' + program.role : qualified ? 'Qualified' :
        bot.study?.key === program.id ? 'Enrolled' : 'Enroll · ' + program.cost + ' cr';
      action.onclick = () => order({ operation: release ? 'release' : hire ? 'hire' : 'enrol', key: program.id, target: bot.name });
    }
    const next = nextDiscovery(city);
    const points = city.research.points;
    text('research-points', points + ' research points');
    text('discovery-info', next ? technologies[next][0] + ' · ' + technologies[next][1] : 'All industrial discoveries complete.');
    const unlock = el('discover-tech');
    unlock.disabled = !next || points < cost(next);
    unlock.textContent = next ? 'Unlock · ' + cost(next) + ' points' : 'Complete';
    unlock.onclick = () => order({ operation: 'discover', key: next });
  }
  return render;
}
