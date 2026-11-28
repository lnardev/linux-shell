const RESET_MS = 1400;
const timers = new WeakMap();

export const COPY_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h8"/></svg>';

/** Copies text and shows the outcome on the button; the label lives in data-state so repeated clicks are safe. */
export async function copyFrom(button, text) {
  let state = 'copied';
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    state = 'failed';
  }
  clearTimeout(timers.get(button));
  button.dataset.state = state;
  timers.set(button, setTimeout(() => delete button.dataset.state, RESET_MS));
}
