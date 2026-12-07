interface FadeRange {
  start: number;
  end: number;
  startedAt: number | null;
  duration: number;
}

// MARKER: CHAT_STREAM_FADE_RANGES_START - Track buffered and queued text without restarting earlier fades
export function updateChatStreamFades(
  previous: string,
  current: string,
  ranges: FadeRange[],
  active: boolean,
  now: number
): FadeRange[] {
  const before = Array.from(previous);
  const after = Array.from(current);
  let prefix = 0;
  while (prefix < before.length && prefix < after.length && before[prefix] === after[prefix]) prefix++;
  let suffix = 0;
  while (
    suffix < before.length - prefix && suffix < after.length - prefix &&
    before[before.length - 1 - suffix] === after[after.length - 1 - suffix]
  ) suffix++;

  const result: FadeRange[] = [];
  for (const range of ranges) {
    if (range.startedAt !== null && now - range.startedAt >= range.duration) continue;
    const prefixEnd = Math.min(range.end, prefix);
    if (range.start < prefixEnd) result.push({ ...range, end: prefixEnd });
    const suffixStart = Math.max(range.start, before.length - suffix);
    if (suffixStart < range.end) {
      const shift = after.length - before.length;
      result.push({ ...range, start: suffixStart + shift, end: range.end + shift });
    }
  }
  if (active && prefix < after.length - suffix) {
    result.push({ start: prefix, end: after.length - suffix, startedAt: null, duration: 0 });
  }
  return result.sort((left, right) => left.start - right.start);
}
// MARKER: CHAT_STREAM_FADE_RANGES_END

// MARKER: CHAT_STREAM_SENTENCE_QUEUE_START - Queue 500ms word-by-word reveals for complete sentences
export function scheduleChatStreamFades(
  text: string,
  ranges: FadeRange[],
  now: number,
  flush: boolean
): FadeRange[] {
  const characters = Array.from(text);
  const result = ranges.filter(range => range.startedAt !== null && now - range.startedAt < range.duration);
  let nextStart = result.reduce((end, range) => Math.max(end, (range.startedAt ?? now) + range.duration), now);
  const pending = ranges.filter(range => range.startedAt === null);
  const groups: { start: number; end: number }[] = [];
  for (const range of pending) {
    const last = groups[groups.length - 1];
    if (last && last.end === range.start) last.end = range.end;
    else groups.push({ start: range.start, end: range.end });
  }

  const schedule = (start: number, end: number): void => {
    const words: { start: number; end: number }[] = [];
    let position = start;
    while (position < end) {
      const wordStart = position;
      while (position < end && /\s/u.test(characters[position])) position++;
      if (position === end) {
        if (words.length) words[words.length - 1].end = end;
        break;
      }
      while (position < end && !/\s/u.test(characters[position])) position++;
      words.push({ start: wordStart, end: position });
    }
    if (!words.length || !characters.slice(start, end).some(character => !/\s/u.test(character))) return;
    const duration = words.length === 1 ? 500 : 250;
    words.forEach((word, index) => {
      const offset = words.length === 1 ? 0 : 250 * index / (words.length - 1);
      result.push({ ...word, startedAt: nextStart + offset, duration });
    });
    nextStart += 500;
  };

  for (const group of groups) {
    let start = group.start;
    for (let index = group.start; index < group.end; index++) {
      if (/[.!?]/u.test(characters[index])) {
        schedule(start, index + 1);
        start = index + 1;
      }
    }
    if (flush) {
      schedule(start, group.end);
    } else if (characters.slice(start, group.end).some(character => !/\s/u.test(character))) {
      result.push({ start, end: group.end, startedAt: null, duration: 0 });
    }
  }
  return result.sort((left, right) => left.start - right.start);
}
// MARKER: CHAT_STREAM_SENTENCE_QUEUE_END

// MARKER: CHAT_STREAM_FADE_RENDER_START - Wrap only currently fading text in the sanitized Markdown DOM
export function renderChatStreamFades(element: HTMLElement, ranges: FadeRange[], now: number): void {
  for (const span of Array.from(element.querySelectorAll('.chat-stream-fade'))) {
    span.replaceWith(...Array.from(span.childNodes));
  }
  element.normalize();
  const document = element.ownerDocument;
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  const textNodes: Text[] = [];
  while (walker.nextNode()) {
    if (walker.currentNode instanceof Text) textNodes.push(walker.currentNode);
  }

  let offset = 0;
  for (const node of textNodes) {
    const characters = Array.from(node.data);
    const end = offset + characters.length;
    const matching = ranges.filter(range => range.start < end && range.end > offset);
    if (matching.length && node.data.trim()) {
      const fragment = document.createDocumentFragment();
      let position = 0;
      for (const range of matching) {
        const start = Math.max(range.start - offset, 0);
        const stop = Math.min(range.end - offset, characters.length);
        if (start > position) fragment.append(document.createTextNode(characters.slice(position, start).join('')));
        const span = document.createElement('span');
        span.className = range.startedAt === null ? 'chat-stream-fade chat-stream-fade-pending' : 'chat-stream-fade';
        if (range.startedAt !== null) {
          span.style.animationDelay = `${range.startedAt - now}ms`;
          span.style.animationDuration = `${range.duration}ms`;
        }
        span.textContent = characters.slice(start, stop).join('');
        fragment.append(span);
        position = stop;
      }
      if (position < characters.length) fragment.append(document.createTextNode(characters.slice(position).join('')));
      node.replaceWith(fragment);
    }
    offset = end;
  }
}
// MARKER: CHAT_STREAM_FADE_RENDER_END
