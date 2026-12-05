// MARKER: CHAT_COORDINATOR_START - Keep each chat group's state and active turn in shared memory
const groups = {
  embedded: { ports: new Set(), state: null, agent: null, owner: null, notice: '' },
  expanded: { ports: new Set(), state: null, agent: null, owner: null, notice: '' }
};

function notify(group) {
  for (const port of group.ports) {
    port.postMessage({
      type: 'state',
      state: group.state,
      busy: group.owner !== null,
      retryable: !!group.agent?.pending,
      notice: group.notice
    });
  }
}

onconnect = event => {
  const port = event.ports[0];
  let group;
  port.onmessage = ({ data }) => {
    if (!data || typeof data !== 'object') return;
    if (data.type === 'join' && (data.group === 'embedded' || data.group === 'expanded') && !group) {
      group = groups[data.group];
      group.ports.add(port);
      notify(group);
      return;
    }
    if (!group || !group.ports.has(port)) return;
    if (data.type === 'close') {
      group.ports.delete(port);
      if (group.owner === port) {
        group.owner = null;
        group.notice = group.agent?.pending
          ? 'The previous tab closed during a request. Retry or cancel it; an action may already have occurred.'
          : 'The previous tab closed during a request. Please send your message again.';
        if (!group.agent?.pending && group.state) {
          const messages = group.state.messages;
          if (messages.at(-1)?.role === 'assistant' && !messages.at(-1).content) messages.pop();
        }
      }
      notify(group);
      port.close();
      return;
    }
    if (data.type === 'acquire') {
      const acquired = group.owner === null;
      if (acquired) {
        group.owner = port;
        group.notice = '';
      }
      port.postMessage({ type: 'reply', id: data.id, acquired, state: group.state, agent: acquired ? group.agent : null });
      notify(group);
      return;
    }
    if (data.type === 'publish' && (group.owner === null || group.owner === port)) {
      group.state = data.state;
      notify(group);
      return;
    }
    if (data.type === 'checkpoint' || data.type === 'finish') {
      if (group.owner !== port) {
        port.postMessage({ type: 'reply', id: data.id, error: 'The chat request no longer owns this session.' });
        return;
      }
      group.state = data.state;
      group.agent = data.agent;
      if (data.type === 'finish') group.owner = null;
      port.postMessage({ type: 'reply', id: data.id, acquired: true });
      notify(group);
    }
  };
  port.start();
};
// MARKER: CHAT_COORDINATOR_END
