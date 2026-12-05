// MARKER: CHAT_TURN_SCROLL_START - Keep the latest question and the start of its answer in view
export class ChatTurnScroll {
  private following = true;

  startTurn(): void {
    this.following = true;
  }

  onScroll(container: HTMLElement, questionSelector: string): void {
    const questions = container.querySelectorAll<HTMLElement>(questionSelector);
    const question = questions[questions.length - 1];
    if (!question) return;
    const offset = question.getBoundingClientRect().top - container.getBoundingClientRect().top - container.clientTop;
    this.following = Math.abs(offset - 16) <= 2 || (container.scrollTop === 0 && offset >= 16);
  }

  update(container: HTMLElement, questionSelector: string, messageSelector: string): void {
    const questions = container.querySelectorAll<HTMLElement>(questionSelector);
    const messages = container.querySelectorAll<HTMLElement>(messageSelector);
    const question = questions[questions.length - 1];
    const lastMessage = messages[messages.length - 1];
    const spacer = container.querySelector<HTMLElement>('.chat-scroll-spacer');
    if (!question || !lastMessage || !spacer) return;

    const turnHeight = lastMessage.getBoundingClientRect().bottom - question.getBoundingClientRect().top;
    const bottomPadding = parseFloat(getComputedStyle(container).paddingBottom);
    spacer.style.height = `${Math.max(0, container.clientHeight - 16 - turnHeight - bottomPadding)}px`;
    if (this.following) {
      const offset = question.getBoundingClientRect().top - container.getBoundingClientRect().top - container.clientTop;
      container.scrollTop += offset - 16;
    }
  }
}
// MARKER: CHAT_TURN_SCROLL_END
