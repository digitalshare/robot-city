import { frontier, islands, dronePosition, settlementCost, settlementBlocker, setSeed,
  startSurvey, surveyCost, surveyDuration, surveyProgress } from '../town/frontier.js';
import { sectorRadiusAt, graphNode } from '../town/data.js';
import { economy } from '../town/economy.js';
import { persistRoster } from '../town/robots.js';
import { world } from '../town/world.js';

const x0 = 310, z0 = 250;
function draw(canvas) {
  const ctx = canvas.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, x0, z0);
  ctx.clearRect(-x0, -z0, canvas.width, canvas.height);
  function line(a, b, color, width) {
    ctx.beginPath();
    ctx.moveTo(...a);
    ctx.lineTo(...b);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }
  for (let x = -300; x <= 300; x += 50) line([x, -250], [x, 430], '#164766', 1);
  for (let z = -250; z <= 430; z += 50) line([-310, z], [310, z], '#164766', 1);
  function coast(sector, fill, outline) {
    const [x, z] = sector.offset;
    ctx.beginPath();
    for (let i = 0; i < 96; i++) {
      const a = i * Math.PI / 48;
      const r = sectorRadiusAt(a, sector);
      ctx.lineTo(x + Math.cos(a) * r, z + Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = outline;
    ctx.lineWidth = 4;
    ctx.stroke();
  }
  for (const sector of world.sectors) if (!sector.radii) coast(sector, '#387f80', '#6eb2b0');
  const pier = graphNode('br2');
  line([0, 58], [pier.x, pier.z], '#a9c8cc', 8);
  ctx.textAlign = 'center';
  ctx.font = 'bold 24px system-ui';
  ctx.fillStyle = 'white';
  ctx.fillText('Robot City', 0, 7);
  for (const island of islands) {
    const i = island.index;
    const connected = frontier.settled.includes(i);
    ctx.setLineDash(connected ? [] : [8, 9]);
    line([pier.x, pier.z], island.offset, connected ? '#78f2cd' : '#7298ac', connected ? 7 : 3);
    ctx.setLineDash([]);
    const surveyed = frontier.surveyed.includes(i);
    coast(island, surveyed ? island.color : '#24506c', i === frontier.selected ? '#ffda85' : '#719dad');
    ctx.fillStyle = surveyed ? '#10273e' : 'white';
    ctx.fillText(String(i + 1), island.offset[0], island.offset[1] + 8);
  }
  if (frontier.mission) {
    ctx.beginPath();
    ctx.arc(...dronePosition(), 10, 0, Math.PI * 2);
    ctx.fillStyle = '#ffb539';
    ctx.fill();
  }
}

export function initAtlas(api, close, el) {
  const chart = el('chart');
  const text = (key, value) => el(key).textContent = value;
  function select(i) {
    frontier.selected = i;
    persistRoster();
    text('atlas-status', '');
    refresh();
  }
  const tabs = islands.map(({ index }) => {
    const button = document.createElement('button');
    button.onclick = () => select(index);
    el('islands').append(button);
    return button;
  });
  chart.onclick = event => {
    const rect = chart.getBoundingClientRect();
    const x = (event.clientX - rect.left) * chart.width / rect.width - x0;
    const z = (event.clientY - rect.top) * chart.height / rect.height - z0;
    const hit = islands.find(({ offset }) => Math.hypot(x - offset[0], z - offset[1]) < 82);
    if (hit) select(hit.index);
  };
  el('seed').value = frontier.seed;
  el('seed-form').onsubmit = event => {
    event.preventDefault();
    if (setSeed(el('seed').valueAsNumber)) select(0);
  };
  el('survey').onclick = () => {
    if (startSurvey(frontier.selected)) {
      persistRoster();
      text('atlas-status', '');
    }
    refresh();
  };
  el('found').onclick = () => {
    const error = api.settleIsland(frontier.selected);
    text('atlas-status', error || 'Settlement connected. Crews are on duty.');
    refresh();
  };
  el('visit-island').onclick = () => {
    close();
    api.viewIsland(frontier.selected);
  };
  function refresh() {
    if (el('exploration').classList.contains('hidden')) return;
    const { selected, mission, surveyed, settled } = frontier;
    const island = islands[selected], known = surveyed.includes(selected), built = settled.includes(selected);
    draw(chart);
    tabs.forEach((tab, i) => {
      tab.textContent = (i + 1) + ' · ' + islands[i].name;
      tab.setAttribute('aria-pressed', String(i === selected));
    });
    const locked = !!mission || surveyed.length > 0;
    el('seed').disabled = locked;
    el('apply-seed').hidden = locked;
    if (locked) el('seed').value = frontier.seed;
    text('island-name', island.name + (built ? ' · Connected' : known ? ' · Surveyed' : ' · Unexplored'));
    text('survey-result', known ? island.title + ' · ' + island.yield + ' per council meeting' :
      'Send a survey drone to identify resources and a site for a new settlement.');
    text('island-stock', economy.credits + ' cr · ' + economy.stock.supplies + ' supplies · ' + economy.stock.parts + ' parts');
    el('survey').hidden = known;
    el('survey').disabled = !!mission || economy.credits < surveyCost;
    text('survey', 'Survey · ' + surveyCost + ' cr · ' + surveyDuration() + 's');
    el('flight').hidden = !mission;
    el('flight').value = surveyProgress();
    text('flight-info', mission ? 'Surveying ' + islands[mission.index].name + ' · ' +
      Math.ceil(mission.duration * (1 - surveyProgress())) + 's left' : settled.length + ' / 3 connected');
    el('visit-island').disabled = !known && mission?.index !== selected;
    el('found').hidden = !known || built;
    const blocker = settlementBlocker(selected);
    el('found').disabled = !!blocker;
    const { credits, supplies, parts } = settlementCost;
    text('cost', built ? island.buildings.map(b => b.name.split(' · ')[1]).join(' · ') :
      'Settlement · ' + credits + ' cr + ' + supplies + ' supplies + ' + parts + ' parts. Keep 100 cr in reserve.' +
      (known && blocker ? ' ' + blocker : ''));
  }
  return refresh;
}
