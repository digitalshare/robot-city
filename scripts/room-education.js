import { campusError, campusFor, careerError, course, nextDiscovery, studyError } from '../src/room-education.js';
import { record } from '../src/town/economy.js';
import { discover, technologies } from '../src/town/research.js';

export function educationOrder(city, action) {
  const { operation, key } = action;
  if (operation === 'build') {
    const campus = campusFor(key);
    if (!campus) return 'Unknown campus.';
    const error = campusError(city, campus);
    if (error) return error;
    city.education ??= {};
    city.education[key] = true;
    city.stock.parts -= campus.parts;
    record('Opened ' + campus.name, -campus.cost, city);
    return;
  }
  if (operation === 'discover') {
    if (!key || key !== nextDiscovery(city) || !discover(city, key)) return 'Research unavailable.';
    record('Discovered ' + technologies[key][0], 0, city);
    return;
  }
  const bot = city.citizens.find(b => b.name === action.target);
  const program = course(key);
  if (!bot || !program) return 'Unknown resident or program.';
  if (operation === 'enrol') {
    const error = studyError(city, bot, program);
    if (error) return error;
    delete bot.commute;
    bot.study = { key, remaining: program.duration };
    bot.activity = 'Enrolled in ' + program.title;
    city.stock.supplies -= 2;
    record(bot.name + ' enrolled in ' + program.title, -program.cost, city);
  } else if (operation === 'hire') {
    const error = careerError(city, bot, program);
    if (error) return error;
    delete bot.commute;
    bot.career = key;
    bot.activity = 'Assigned as ' + program.role;
    record(bot.name + ' hired as ' + program.role, 0, city);
  } else if (operation === 'release' && bot.career === key) {
    delete bot.career;
    delete bot.onDuty;
    bot.activity = 'Returning to regular work';
    record(bot.name + ' left ' + program.role + ' post', 0, city);
  } else return 'Invalid education order.';
}

// Students and specialists replace the usual commute and output for this tick.
export function tickEducation(city, bot) {
  const program = course(bot.study?.key ?? bot.career);
  if (!program) return false;
  const campus = campusFor(program.campus);
  const goal = bot.study ? campus.bearing : program.bearing;
  const destination = bot.study ? campus.name : program.role;
  const delta = ((goal - bot.bearing + 540) % 360) - 180;
  if (Math.abs(delta) > 4) {
    bot.bearing = (bot.bearing + Math.sign(delta) * 4 + 360) % 360;
    bot.activity = 'Heading to ' + destination;
    return true;
  }
  bot.bearing = goal;
  if (bot.study) {
    if (city.incident || city.power < 10.5) {
      bot.activity = city.incident ? 'Class paused · Emergency' : 'Class paused · Low power';
      return true;
    }
    bot.activity = 'Studying ' + program.title;
    if (--bot.study.remaining === 0) {
      bot.qualifications ??= [];
      bot.qualifications.push(program.id);
      delete bot.study;
      bot.activity = 'Graduated · ' + program.title;
      record(bot.name + ' completed ' + program.title, 0, city);
    }
    return true;
  }
  bot.onDuty = !city.incident && city.power >= 10.5;
  bot.activity = program.role + (bot.onDuty ? ' · On duty' : ' · Suspended');
  if (bot.career === 'science' && bot.onDuty && city.elapsed % 10 === 0 && nextDiscovery(city)) {
    city.power -= 0.5;
    city.production += 0.5;
    city.research.points += 5;
  }
  return true;
}
