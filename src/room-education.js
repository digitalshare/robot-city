import { sick } from './room-health.js';
import { branches, knows } from './town/research.js';

export const campuses = [
  { id: 'school', name: 'Community school', pos: [5, -73], footprint: 5, bearing: 176, seats: 2, cost: 65, parts: 2 },
  { id: 'institute', name: 'Vocational institute', pos: [15, -84], footprint: 5, bearing: 170, seats: 2, cost: 85, parts: 3 },
  { id: 'university', name: 'University', pos: [-14, -78], bearing: 190, seats: 1 },
];
export const programs = [
  { id: 'foundation', title: 'Core skills', campus: 'school', cost: 15, duration: 20, benefit: 'Required for all specialist courses' },
  { id: 'engineering', title: 'Industrial engineering', campus: 'institute', cost: 35, duration: 30,
    role: 'Process engineer', bearing: 26, benefit: 'One extra part or kit per factory batch when storage allows' },
  { id: 'hospitality', title: 'Hotel operations', campus: 'institute', cost: 30, duration: 30,
    role: 'Hotel manager', bearing: 55, benefit: 'Adds 10 points to guest satisfaction' },
  { id: 'physician', title: 'Clinical robotics', campus: 'university', cost: 45, duration: 40,
    role: 'Hospital physician', bearing: 157, benefit: 'Doubles hospital care speed while on duty' },
  { id: 'science', title: 'Applied science', campus: 'university', cost: 50, duration: 40,
    role: 'Researcher', bearing: 190, benefit: 'Earns 5 research points per 10s for 0.5 kWh' },
];
export const course = id => programs.find(p => p.id === id);
export const campusFor = id => campuses.find(c => c.id === id);
export const enrolled = (city, campus) => city.citizens.filter(bot => course(bot.study?.key)?.campus === campus).length;
export const nextDiscovery = city => branches.Industry.find(key => !knows(city, key));
export const staffed = (city, key) => city.citizens?.some(bot => bot.career === key && bot.onDuty) ?? false;

export function campusError(city, campus) {
  if (!campus.cost || city.education?.[campus.id]) return 'Open';
  if (city.credits < 100 + campus.cost) return 'Keep 100 cr in reserve';
  if (city.stock.parts < campus.parts) return 'Need more machine parts';
}

export function studyError(city, bot, program) {
  if (bot.visit || sick(bot)) return 'Resident recovering';
  if (bot.study) return 'Already studying';
  if (bot.career) return 'Leave specialist post first';
  if (bot.commute?.line) return 'Finish bus trip first';
  if (bot.qualifications?.includes(program.id)) return 'Qualified';
  if (program.id !== 'foundation' && !bot.qualifications?.includes('foundation')) return 'Complete core skills first';
  const campus = campusFor(program.campus);
  if (campus.cost && !city.education?.[campus.id]) return 'Open ' + campus.name;
  if (enrolled(city, campus.id) >= campus.seats) return 'Class full';
  if (city.credits < 100 + program.cost) return 'Keep 100 cr in reserve';
  if (city.stock.supplies < 2) return 'Need 2 supplies';
}

export function careerError(city, bot, program) {
  if (!program.role || !bot.qualifications?.includes(program.id)) return 'Qualification required';
  if (bot.visit || sick(bot) || bot.study || bot.career || bot.commute?.line) return 'Resident unavailable';
  if (city.citizens.some(worker => worker.career === program.id)) return 'Post filled';
  if (program.id === 'engineering' && !city.industry?.plants.works && !city.industry?.plants.medical)
    return 'Build a machine shop or medical plant';
  if (program.id === 'hospitality' && !city.tourism) return 'Open a hotel';
}
