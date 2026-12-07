interface FadeRange {
  start: number;
  end: number;
  startedAt: number;
}

// MARKER: CHAT_STREAM_FADE_RANGES_START - Track new visible text without restarting earlier fades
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
    if (now - range.startedAt >= 400) continue;
    const prefixEnd = Math.min(range.end, prefix);
    if (range.start < prefixEnd) result.push({ ...range, end: prefixEnd });
    const suffixStart = Math.max(range.start, before.length - suffix);
    if (suffixStart < range.end) {
      const shift = after.length - before.length;
      result.push({ ...range, start: suffixStart + shift, end: range.end + shift });
    }
  }
  if (active && prefix < after.length - suffix) {
    result.push({ start: prefix, end: after.length - suffix, startedAt: now });
  }
  return result.sort((left, right) => left.start - right.start);
}
// MARKER: CHAT_STREAM_FADE_RANGES_END

// MARKER: CHAT_STREAM_FADE_RENDER_START - Wrap only currently fading text in the sanitized Markdown DOM
export function renderChatStreamFades(element: HTMLElement, ranges: FadeRange[], now: number): void {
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
        span.className = 'chat-stream-fade';
        span.style.animationDelay = `-${Math.max(0, now - range.startedAt)}ms`;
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
