// Answer operational questions directly from the simulation, even offline.
export function shiftReply(robot, message) {
  const profile = robot.society;
  const question = message
    .trim()
    .toLowerCase()
    .replace(/[?!.]+$/, '');
  if (profile?.intelligence) {
    const { mood, goal, decisions, highlights } = profile.intelligence;
    if (/^(goal|goals|what is your goal)$/.test(question))
      return goal.label + ' · ' + goal.current + ' of ' + goal.target + '.';
    if (/^(mood|how are you|how do you feel)$/.test(question)) return 'I feel ' + mood.toLowerCase() + '.';
    if (/^(why|decisions|why did you choose that)$/.test(question))
      return decisions[0] || 'I’ll choose my next activity after my first assignment.';
    if (/^(milestones|long-term memories)$/.test(question))
      return highlights.slice(0, 3).join('\n') || 'I haven’t recorded any milestones yet.';
  }
  if (profile) {
    if (/^(personality|who are you|tell me about yourself)$/.test(question))
      return (
        "I'm " +
        robot.name +
        ', a' +
        (/^[aeiou]/i.test(profile.personality) ? 'n ' : ' ') +
        profile.personality +
        '. ' +
        profile.description
      );
    if (/^(friends|who are your friends|who do you know)$/.test(question))
      return (
        profile.relationships
          .slice(0, 5)
          .map((r) => r.name + ' · ' + r.level + ' (' + r.count + ')')
          .join(' · ') || 'I haven’t met anyone on the streets yet.'
      );
    if (/^(memories|what do you remember|recent conversations)$/.test(question))
      return (
        profile.memories
          .slice(0, 3)
          .map((m) => m.time + ' ' + m.text)
          .join('\n') || 'My journal is empty so far.'
      );
    if (/^(routine|plans|what are your plans)$/.test(question))
      return (
        profile.period +
        ' preference · ' +
        profile.preference +
        '. I finish my assignment and check my battery first.'
      );
  }
  const job = robot.job;
  if (!job) return null;
  const text = question;
  if (/^(history|log|recent jobs|what (have you done|did you do))$/.test(text)) {
    return job.history.length ? job.history.join(' · ') : 'My activity log is empty so far.';
  }
  if (
    /^(status|battery|job|where are you going|what are you doing|how much charge do you have)$/.test(text)
  ) {
    const resume = job.charging ? ' After charging: ' + job.next + '.' : '';
    return (
      job.duty +
      ' · ' +
      job.status +
      '. Battery ' +
      job.battery +
      '%. ' +
      job.completed +
      ' jobs completed.' +
      resume
    );
  }
  return null;
}

export async function chatWithRobot(robot, message) {
  const reply = shiftReply(robot, message);
  if (reply) return { ok: true, reply, provider: 'local' };
  // Keep the local journal and contacts on this device. The optional agent
  // receives only a short personality and routine alongside existing shift data.
  const { society, ...identity } = robot;
  if (society)
    identity.personality = society.personality + ' · ' + society.description + ' · ' + society.period;
  if (society?.intelligence) {
    const { mood, goal } = society.intelligence;
    identity.personality += ' · ' + mood + ' · Goal: ' + goal.label;
  }
  let response;
  try {
    response = await fetch('/__robot-chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        robotId: robot.agentKey || `robot:${robot.id}`,
        robot: identity,
        message,
      }),
      signal: AbortSignal.timeout(120_000),
    });
  } catch {
    return { ok: false, message: 'Robot agent service is unavailable.' };
  }
  let data = null;
  try {
    data = await response.json();
  } catch {
    /* handled as a generic failure */
  }
  if (!response.ok) {
    return { ok: false, message: data?.error || `Robot agent request failed (${response.status}).` };
  }
  if (typeof data?.reply !== 'string' || !data.reply.trim()) {
    return { ok: false, message: 'Robot agent returned no reply.' };
  }
  return { ok: true, reply: data.reply, provider: data.provider || 'agent' };
}
