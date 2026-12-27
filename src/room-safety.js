export const stations = [
  { id: 'west', name: 'West precinct', pos: [-77, 12], footprint: 6 },
  { id: 'parkway', name: 'Parkway precinct', pos: [-72, 30], footprint: 6 },
];
export const districts = [
  { id: 'center', name: 'City center', incident: 'Market vandalism', program: 'Neighborhood watch' },
  { id: 'port', name: 'Waterfront', incident: 'Pier theft', program: 'Pier lighting' },
  { id: 'works', name: 'Industry', incident: 'Missing cargo', program: 'Cargo registry' },
];
export const stationFor = id => stations.find(s => s.id === id);
export const districtFor = id => districts.find(d => d.id === id);
export const patrols = state => Object.values(state?.units ?? {}).filter(Boolean);
export const drain = state => patrols(state).length * 0.05;
export const powered = city => city.power >= 10 + drain(city.safety);

export function rating(city) {
  const state = city.safety;
  if (!state) return 70;
  const coverage = powered(city) ? patrols(state).length : 0;
  return Math.max(0, Math.min(100, 70 + coverage * 8 + state.programs.length * 5 -
    Object.keys(state.cases).length * 20 - state.penalty));
}

export function safetyEffect(city) {
  const score = rating(city);
  return score >= 85 ? 1 : score < 45 ? -2 : score < 60 ? -1 : 0;
}

export function safetyError(city, { key, station, district, caseId }) {
  const state = city.safety;
  if (key === 'open') {
    if (!stationFor(station)) return 'Unknown precinct.';
    if (state?.units[station] !== undefined) return 'Already open.';
    if (city.stock.parts < 4 || city.credits < 220) return 'Need 4 parts and 120 cr plus a 100 cr reserve.';
    return;
  }
  if (!state) return 'Open a police station first.';
  if (key === 'assign') {
    if (!stationFor(station) || state.units[station] === undefined) return 'Unknown patrol.';
    if (state.cases[state.units[station]]?.investigating) return 'Finish the investigation first.';
    if (district === null && state.units[station]) return;
    if (!districtFor(district)) return 'Choose a district.';
    if (patrols(state).includes(district)) return 'Already patrolled.';
    return;
  }
  if (!districtFor(district)) return 'Unknown district.';
  const current = state.cases[district];
  switch (key) {
    case 'program':
      if (state.programs.includes(district)) return 'Program funded.';
      if (city.credits < 160) return 'Keep 100 cr in reserve.';
      return;
    case 'report':
      if (current) return 'Already reported.';
      if (state.cooldown[district] > city.elapsed) return 'Recently closed.';
      return;
    case 'investigate':
      if (!current || caseId !== current.id || current.investigating) return 'Case unavailable.';
      if (!patrols(state).includes(district)) return 'Assign a patrol here first.';
      if (!powered(city)) return 'Low power.';
      return;
    default: return 'Unknown public safety order.';
  }
}
