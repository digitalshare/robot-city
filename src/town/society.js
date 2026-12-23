import { skillReport } from './research.js';
import { decide, destinations, highlight, intelligenceReport, mind, restoreMind } from './intelligence.js';
import { scenarios } from './emergencies.js';
import { hashId } from './spaces.js';
import { world } from './world.js';
import { economy } from './economy.js';
import { graphNode } from './data.js';

const traits = [
  {
    name: 'Explorer',
    activity: 'Study break',
    place: 'university',
    description: 'I like learning how the city works.',
    question: 'Found a new route today?',
    answer: 'I’m looking for a shortcut past the university.',
  },
  {
    name: 'Neighbor',
    activity: 'Coffee break',
    place: 'cafe',
    description: 'I make time to catch up with familiar faces.',
    question: 'Where should we meet after work?',
    answer: 'Buddy Cafe is my favorite place to catch up.',
  },
  {
    name: 'Athlete',
    activity: 'Training session',
    place: 'sports',
    description: 'I like a lap around the stadium between shifts.',
    question: 'Up for a lap at the stadium?',
    answer: 'I’ll bring my stopwatch.',
  },
  {
    name: 'Naturalist',
    activity: 'Pond walk',
    place: 'park',
    description: 'I take quiet breaks by the park pond.',
    question: 'Have you seen the pond today?',
    answer: 'I like watching the reflections through the trees.',
  },
];
const traitOf = (rec) => traits[hashId(rec.agentKey || 'robot:' + rec.id) % traits.length];
export const personality = (rec) => traitOf(rec).name;
const building = (id) => world.buildings.find((b) => b.id === id);
const byId = (id) => world.robots.find((r) => r.id === id);
const journalLimit = 12;
let minutes = 840;
export function setSocietyTime(value) {
  minutes = Math.floor(value);
}
function timeLabel() {
  return [Math.floor(minutes / 60), minutes % 60].map((n) => String(n).padStart(2, '0')).join(':');
}

function life(rec) {
  return (rec.social ??= { links: [], memories: [], notes: [] });
}
export function restoreSocial(rec, validIds) {
  const saved = rec.social;
  delete rec.social;
  if (!saved) return;
  const social = life(rec);
  if (saved.mind) social.mind = restoreMind(saved.mind);
  const list = (x) => (Array.isArray(x) ? x : []);
  for (const link of list(saved.links)) {
    if (
      link?.id === rec.id ||
      !validIds.has(link?.id) ||
      !Number.isSafeInteger(link.count) ||
      link.count <= 0 ||
      !Number.isFinite(link.at) ||
      link.at < 0 ||
      link.at > economy.elapsed ||
      social.links.some((l) => l.id === link.id)
    )
      continue;
    social.links.push({ id: link.id, count: link.count, at: link.at });
  }
  social.memories = list(saved.memories)
    .filter((m) => typeof m?.text === 'string' && typeof m.time === 'string')
    .slice(0, journalLimit)
    .map((m) => ({ text: m.text.slice(0, 350), time: m.time.slice(0, 5) }));
  social.notes = list(saved.notes)
    .filter((n) => typeof n === 'string')
    .slice(0, 5)
    .map((n) => n.slice(0, 160));
}
export function removeContact(id) {
  for (const rec of world.robots) {
    if (rec.social) rec.social.links = rec.social.links.filter((l) => l.id !== id);
  }
}
function remember(rec, text) {
  const { memories } = life(rec);
  memories.unshift({ time: timeLabel(), text });
  if (memories.length > journalLimit) memories.pop();
}
export function noteReply(rec, message) {
  const text = message.trim();
  if (/^remember\b/i.test(text)) {
    const note = text.slice(8).trim();
    if (!note || note.length > 160) return 'Use “remember” followed by a note of 1–160 characters.';
    const { notes } = life(rec);
    notes.unshift(note);
    if (notes.length > 5) notes.pop();
    return 'I saved that in my local notes.';
  }
  if (/^notes[?!.]*$/i.test(text)) return life(rec).notes.join(' · ') || 'I have no saved notes.';
  if (/^forget notes[?!.]*$/i.test(text)) {
    life(rec).notes = [];
    return 'I cleared my local notes.';
  }
  return null;
}
function connect(rec, other, at) {
  const { links } = life(rec);
  let link = links.find((l) => l.id === other.id);
  if (!link) {
    link = { id: other.id, count: 0, at };
    links.push(link);
  }
  link.count++;
  link.at = at;
}
function ready(rec, at) {
  return !rec.job?.charging && !life(rec).links.some((l) => at - l.at < 6);
}
// Walkers use accepted street positions. No conversations through a remote
// destination, and each robot can participate only once per cooldown.
export function meetNearby(walkers, at = economy.elapsed) {
  const available = walkers.filter((w) => ready(w.rec, at));
  for (const a of available) {
    if (!ready(a.rec, at)) continue;
    let partner,
      nearest = 4;
    for (const b of available) {
      if (a === b) continue;
      const d = Math.hypot(a.x - b.x, a.z - b.z);
      if (d >= nearest || !ready(b.rec, at)) continue;
      if (life(a.rec).links.some((l) => l.id === b.id && at - l.at < 30)) continue;
      partner = b;
      nearest = d;
    }
    if (!partner) continue;
    const first = a.rec,
      second = partner.rec;
    connect(first, second, at);
    connect(second, first, at);
    const count = life(first).links.find((l) => l.id === second.id).count;
    const speaker = count % 2 ? first : second;
    const listener = speaker === first ? second : first;
    const topic = traitOf(speaker);
    const [question, reply] = conversation(topic, listener, count);
    const text = speaker.name + ' asked “' + question + '” ' + listener.name + ' replied “' + reply + '”';
    remember(first, text);
    remember(second, text);
    if (count === 2 || count === 5) {
      const level = count === 2 ? 'Became friends with ' : 'Became close friends with ';
      highlight(first, level + second.name + '. ' + text);
      highlight(second, level + first.name + '. ' + text);
    }
  }
}
function conversation(topic, listener, count) {
  const site = economy.incident?.site;
  if (site) return ['Any news?', scenarios[site].name + ' at ' + building(site).name + '. Check City Hall.'];
  const job = listener.job;
  if (!job || count === 1) return [topic.question, topic.answer];
  if (job.station)
    return ['Need a break?', 'I’m heading to a charger with ' + Math.round(job.battery) + '% left.'];
  const destination = building(job.phase === 'pickup' ? listener.home : job.to);
  if (job.visit && destination)
    return ['Where are you going on your break?', 'I’m off to ' + destination.name + '.'];
  switch (count % 4) {
    case 2:
      return ['Any plans after work?', traitOf(listener).description];
    case 3:
      return [
        'How’s your shift going?',
        'I’ve finished ' + job.completed + (job.completed === 1 ? ' job.' : ' jobs.'),
      ];
    case 0:
      if (destination) return ['Where to next?', 'My next stop is ' + destination.name + '.'];
      break;
  }
  return ['How’s your battery?', 'I’m at ' + Math.round(job.battery) + '% charge.'];
}
function routine() {
  if (minutes < 360 || minutes >= 1320) return 'Night';
  if (minutes < 720) return 'Morning';
  if (minutes < 1020) return 'Afternoon';
  return 'Evening';
}
function contacts(rec) {
  return life(rec)
    .links.map((l) => ({ ...l, robot: byId(l.id) }))
    .filter((l) => l.robot)
    .sort((a, b) => b.count - a.count || b.at - a.at);
}
function preference(rec) {
  const trait = traitOf(rec);
  const period = routine();
  if (period === 'Morning') return { reason: 'Morning work shift' };
  if (period === 'Night') return { to: rec.home, reason: 'Return home' };
  if (economy.incident) return { reason: 'Stay on shift during ' + scenarios[economy.incident.site].name };
  if (period === 'Evening' || trait.name === 'Neighbor') {
    const friend = contacts(rec).find(
      (l) => l.count >= 2 && l.robot.home !== rec.home && building(l.robot.home),
    );
    if (friend) return { to: friend.robot.home, reason: 'Visit a friend', friend: true };
  }
  if (trait.name === 'Explorer') {
    const { visits } = mind(rec);
    const options = destinations.filter(id => building(id) && graphNode('b:' + id));
    options.sort((a, b) => visits[a] - visits[b]);
    if (options.length) return { to: options[0], reason: visits[options[0]] ? 'Revisit a less familiar place' : 'Explore a new venue' };
  }
  return { to: trait.place, reason: trait.activity };
}
export function chooseVisit(rec) {
  const job = rec.job;
  const skip = reason => {
    decide(rec, reason);
    return null;
  };
  if (job.contract) return skip('Continue paid work to earn wages');
  const reserve = mind(rec).breakReserve;
  if (job.station || job.battery < reserve) return skip('Skip break to conserve battery · need ' + reserve + '%');
  if (job.cargo) return skip('Finish carrying cargo');
  if (job.completed % 2 === 0) return skip('Return to work between breaks');
  const plan = preference(rec);
  if (!plan.to) return skip(plan.reason);
  if (job.to === plan.to || !building(plan.to) || !graphNode('b:' + plan.to))
    return skip('Continue working · no new route needed');
  decide(rec, plan.reason + ' · ' + building(plan.to).name);
  return plan;
}
export function finishVisit(rec) {
  const { to, duty, friendVisit } = rec.job;
  const state = mind(rec);
  const name = building(to).name;
  if (!rec.job.lowOnVisit && rec.job.battery >= 38)
    state.breakReserve = Math.max(38, state.breakReserve - 2);
  if (friendVisit) {
    state.reunions++;
    if (state.reunions % 3 === 0) highlight(rec, 'Completed ' + state.reunions + ' friendship visits');
  }
  if (destinations.includes(to)) {
    state.visits[to]++;
    if (state.visits[to] === 1) highlight(rec, 'First personal visit to ' + name);
    if (to === 'park' && state.visits[to] % 3 === 0) highlight(rec, state.visits[to] + ' park visits');
  }
  remember(rec, duty + ' · Visited ' + name + '.');
}
export function societyReport(rec) {
  const trait = traitOf(rec);
  const plan = preference(rec);
  const relationships = contacts(rec).map((l) => ({
    id: l.id,
    name: l.robot.name,
    count: l.count,
    level: l.count >= 5 ? 'Close friend' : l.count >= 2 ? 'Friend' : 'Acquaintance',
  }));
  return {
    skills: skillReport(rec),
    intelligence: intelligenceReport(rec, trait.name),
    personality: trait.name,
    description: trait.description,
    period: routine(),
    preference: plan.to ? plan.reason + ' · ' + building(plan.to)?.name : plan.reason,
    relationships,
    memories: life(rec).memories.map((m) => ({ ...m })),
  };
}
