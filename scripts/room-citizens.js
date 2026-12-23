import { stockLimit } from '../src/town/goods.js';
import { apartments, citizens, profileOf, dayOf, dayLength, greetingError } from '../src/room-citizens.js';
import { goods, record } from '../src/town/economy.js';

const pier = i => [-5, 0, 5, -10, 10, -15, 15, -20, 20][i];

export function initCitizens(city) {
  city.citizens ??= citizens.map((profile, i) => ({
    name: profile.name, bearing: pier(i), activity: 'South pier', produced: 0, bonus: false,
  }));
}

export function greet(city, name, player, target) {
  const bot = city.citizens.find(b => b.name === target);
  if (!bot) return 'Unknown citizen.';
  const error = greetingError(city, bot, player);
  if (error) return error;
  bot.greeted = dayOf(city);
  bot.friend = name;
  bot.bonus = true;
  record('Greeted ' + bot.name, 0, city);
}

function destination(city, profile, i) {
  const lot = apartments.find(a => a.id === city.citizens[i].home);
  const offset = i < 3 ? 0 : (i - 2) * 1.6;
  const unit = lot && city.citizens.filter(b => b.home === lot.id).indexOf(city.citizens[i]);
  const home = lot ? Math.sign(lot.pos[0]) * 16 + (unit - 1) * 2 : -105 + pier(i);
  const time = city.elapsed % dayLength;
  if (time < 40) return [pier(i), 'South pier'];
  if (time >= 200) return [home, 'Home'];
  if (time >= 150) return [profile.breakAt + offset, profile.leisure];
  const incident = city.incident?.site;
  if ((profile.key === 'parts' && incident === 'factory') ||
      (profile.key === 'medicine' && incident === 'sports'))
    return [pier(i), 'Sheltering at the pier'];
  if (!city.productionEnabled || city.power < 10.5)
    return [home, 'Off duty at home'];
  if (city.stock[profile.key] >= stockLimit(city, profile.key))
    return [profile.breakAt + offset, profile.leisure + ' · stock full'];
  return [profile.work + offset, profile.workplace];
}

export function tickCitizens(city) {
  city.citizens.forEach((bot, i) => {
    const profile = profileOf(bot);
    const [goal, activity] = destination(city, profile, i);
    const delta = ((goal - bot.bearing + 540) % 360) - 180;
    if (Math.abs(delta) > 4) {
      bot.bearing = (bot.bearing + Math.sign(delta) * 4 + 360) % 360;
      bot.activity = 'Heading to ' + activity;
      return;
    }
    bot.bearing = goal;
    bot.activity = activity;
    // Output shares the economy's ten-second revision boundary.
    if (activity !== profile.workplace || city.elapsed % 30 !== 0) return;
    const key = profile.key;
    const units = Math.min(1 + Number(bot.bonus), stockLimit(city, key) - city.stock[key],
      Math.floor((city.power - 10) * 2));
    if (units < 1) return;
    city.stock[key] += units;
    city.power -= units / 2;
    city.production += units / 2;
    bot.produced += units;
    if (units === 2) bot.bonus = false;
    record(bot.name + ' produced ' + units + ' × ' + goods[key].label, 0, city);
  });
}
