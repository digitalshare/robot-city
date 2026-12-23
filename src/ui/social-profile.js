export function initSocialProfile(selectRobot, ask) {
  const el = (id) => document.getElementById(id);
  function showLife(open) {
    el('rb-manage').setAttribute('aria-pressed', String(!open));
    el('rb-social').setAttribute('aria-pressed', String(open));
    el('rb-management').classList.toggle('hidden', open);
    for (const id of ['rb-life', 'life-prompts', 'life-help']) el(id).classList.toggle('hidden', !open);
  }
  el('rb-manage').onclick = () => showLife(false);
  el('rb-social').onclick = () => showLife(true);
  for (const b of el('life-prompts').children) b.onclick = () => ask(b.textContent);
  let previous;
  return (profile) => {
    const key = JSON.stringify(profile);
    if (key === previous) return;
    previous = key;
    el('life-trait').textContent = profile.personality;
    el('life-period').textContent = profile.period;
    el('life-description').textContent = profile.description;
    el('life-plan').textContent = profile.preference + ' · Break threshold ' + profile.intelligence.breakReserve + '%';
    const { mood, goal, decisions, highlights } = profile.intelligence;
    el('life-skills').textContent = profile.skills.join('\n');
    el('life-mood').textContent = mood;
    el('life-goal').textContent = goal.label + ' · ' + goal.current + ' / ' + goal.target;
    el('life-progress').max = goal.target;
    el('life-progress').value = goal.current;
    el('life-why').textContent = decisions[0] || 'I’ll decide what to do after my first assignment.';
    for (const [id, entries] of [['life-decisions', decisions], ['life-highlights', highlights]]) {
      const list = el(id);
      list.replaceChildren(...entries.map(text => {
        const item = document.createElement('li');
        item.textContent = text;
        return item;
      }));
      if (!entries.length) list.textContent = 'No entries yet.';
    }
    el('life-count').textContent = 'Connections · ' + profile.relationships.length;
    const links = el('life-links');
    links.replaceChildren(
      ...profile.relationships.map((contact) => {
        const button = document.createElement('button');
        const name = document.createElement('strong');
        name.textContent = contact.name;
        button.append(
          name,
          contact.level + ' · ' + contact.count + (contact.count === 1 ? ' meeting' : ' meetings'),
        );
        button.onclick = () => selectRobot(contact.id);
        return button;
      }),
    );
    if (!links.children.length) links.textContent = 'Robots meet as they pass each other on the streets.';
    const events = el('life-events');
    events.replaceChildren(
      ...profile.memories.map((memory) => {
        const row = document.createElement('div');
        const time = document.createElement('time');
        time.textContent = memory.time;
        row.append(time, memory.text);
        return row;
      }),
    );
    if (!events.children.length) events.textContent = 'Conversations and personal visits will appear here.';
  };
}
