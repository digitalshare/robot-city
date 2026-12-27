// Branch order also breaks ties in autonomous research.
export const branches = {
  Energy: ['battery', 'solar', 'fusion'],
  Industry: ['smart', 'automation', 'replication'],
  Transport: ['electric', 'logistics', 'air'],
  Intelligence: ['learning', 'collective', 'reasoning'],
};
export const technologies = {
  battery: ['Advanced batteries', 'Robots use 20% less charge while moving.'],
  solar: ['Solar generation', 'Generate 6 additional kWh per minute.'],
  fusion: ['Fusion power', 'Generate another 12 kWh per minute.'],
  smart: ['Smart factories', 'Production uses 0.4 instead of 0.5 kWh per unit.'],
  automation: ['Autonomous manufacturing', 'Produce up to two supplies per cycle.'],
  replication: ['Self-replicating machines', 'Produce one additional machine part per cycle.'],
  electric: ['Efficient electric transit', 'Buses use 25% less charge while moving.'],
  logistics: ['Autonomous logistics', 'New regional trips take 20% less time.'],
  air: ['Air freight', 'New regional trips take 40% less time in total.'],
  learning: ['Machine learning', 'Earn one extra research point per assignment.'],
  collective: ['Collective intelligence', 'Earn one point per skilled robot at each council meeting.'],
  reasoning: ['Advanced reasoning', 'Inspections and research visits pay 10 credits instead of 6.'],
};
const costs = [30, 60, 100];
export const skills = { delivery: 'Logistics', inspection: 'Safety', research: 'Science' };
export const newResearch = () => ({ auto: false, points: 0, discoveries: [], history: [] });
export const knows = (city, key) => city.research?.discoveries.includes(key) ?? false;
const valid = n => Number.isSafeInteger(n) && n >= 0;
export const level = xp => xp >= 15 ? 2 : xp >= 5 ? 1 : 0;
export const ranks = ['Trainee', 'Specialist', 'Expert'];

export function restoreSkills(saved) {
  return Object.fromEntries(Object.keys(skills).map(k => [k, valid(saved?.[k]) ? saved[k] : 0]));
}

export function skillReport(rec) {
  return Object.entries(restoreSkills(rec.skills)).map(([k, xp]) =>
    skills[k] + ' · ' + ranks[level(xp)] + ' · ' + xp + ' XP');
}

export function restoreResearch(saved, elapsed) {
  const state = newResearch();
  if (!saved) return state;
  state.auto = saved.auto === true;
  if (valid(saved.points)) state.points = saved.points;
  if (Array.isArray(saved.discoveries)) {
    for (const key of saved.discoveries) {
      if (eligible(state, key)) state.discoveries.push(key);
    }
  }
  if (Array.isArray(saved.history)) state.history = saved.history.filter(event =>
    valid(event?.time) && event.time <= elapsed && typeof event.text === 'string')
    .slice(0, 50).map(({ time, text, discovery }) => ({
      time, text: text.slice(0, 160), discovery: discovery === true,
    }));
  return state;
}

export function chronicle(city, text, discovery = false) {
  const { history } = city.research;
  history.unshift({ time: Math.floor(city.elapsed), text: text.slice(0, 160), discovery });
  // Retain the discovery timeline even after a wave of robot promotions.
  if (history.length > 50) {
    const index = history.findLastIndex(event => !event.discovery);
    history.splice(index, 1);
  }
}

export function train(city, rec) {
  const key = rec.job.delivery ? 'delivery' : rec.modelId === 'scholar' ? 'research' : 'inspection';
  rec.skills ??= restoreSkills();
  const xp = ++rec.skills[key];
  const rank = level(xp);
  if (rank !== level(xp - 1)) chronicle(city, rec.name + ' reached ' + ranks[rank] + ' in ' + skills[key]);
  city.research.points += (key === 'research' ? 3 : 1) + rank + Number(knows(city, 'learning'));
}

function eligible(state, key) {
  return typeof key === 'string' && Object.values(branches).some(path => path.find(id => !state.discoveries.includes(id)) === key);
}

export function cost(key) {
  const path = Object.values(branches).find(ids => ids.includes(key));
  return path ? costs[path.indexOf(key)] : Infinity;
}

export function discover(city, key) {
  const state = city.research;
  if (typeof key !== 'string' || !eligible(state, key) || state.points < cost(key)) return false;
  state.points -= cost(key);
  state.discoveries.push(key);
  chronicle(city, 'Discovered ' + technologies[key][0], true);
  return true;
}

export function priorities(city) {
  const pressure = {
    Energy: city.power < 30 ? 4 : 0,
    Industry: city.stock.parts < 10 || city.stock.supplies < 10 ? 3 : 0,
    Transport: Object.values(city.region).some(route => route.trip) ? 2 : 0,
    Intelligence: 1,
  };
  return Object.keys(branches).sort((a, b) => pressure[b] - pressure[a])
    .map(branch => branches[branch].find(id => !knows(city, id))).filter(Boolean);
}

export function researchMeeting(city, robots) {
  if (knows(city, 'collective')) {
    city.research.points += robots.filter(rec => Object.values(rec.skills || {}).some(xp => level(xp) > 0)).length;
  }
  if (!city.research.auto) return;
  return priorities(city).find(key => discover(city, key));
}
