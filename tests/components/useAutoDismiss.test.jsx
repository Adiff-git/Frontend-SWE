import { fireEvent, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import useAutoDismiss from '../../src/hooks/useAutoDismiss.js';

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

it('resets only for a new notice and uses the latest callback', () => {
  const first = vi.fn();
  const latest = vi.fn();
  const { rerender } = renderHook((props) => useAutoDismiss(props), {
    initialProps: { notice: 'one', onDismiss: first },
  });
  vi.advanceTimersByTime(3000);
  rerender({ notice: 'two', onDismiss: first });
  vi.advanceTimersByTime(3999);
  rerender({ notice: 'two', onDismiss: latest });
  expect(first).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(latest).toHaveBeenCalledOnce();
});

it.each(['click', 'pointerdown'])('delays %s, ignores inside events and cleans up', (interactionEvent) => {
  const onDismiss = vi.fn();
  const { unmount } = renderHook(() => useAutoDismiss({
    notice: 'notice', onDismiss, ignoreSelector: 'button', interactionEvent,
  }));
  const button = document.createElement('button');
  document.body.append(button);
  const interact = (target) => fireEvent(target, new Event(interactionEvent, { bubbles: true }));
  vi.advanceTimersByTime(99);
  interact(document.body);
  vi.advanceTimersByTime(1);
  interact(button);
  button.remove();
  fireEvent(document.body, new Event(interactionEvent === 'click' ? 'pointerdown' : 'click', { bubbles: true }));
  expect(onDismiss).not.toHaveBeenCalled();
  interact(document.body);
  fireEvent.keyDown(document.body);
  expect(onDismiss).toHaveBeenCalledTimes(2);
  unmount();
  interact(document.body);
  fireEvent.keyDown(document.body);
  vi.advanceTimersByTime(4000);
  expect(onDismiss).toHaveBeenCalledTimes(2);
});

it('cancels both timers when the notice is cleared', () => {
  const onDismiss = vi.fn();
  const { rerender } = renderHook((notice) => useAutoDismiss({ notice, onDismiss }), {
    initialProps: 'notice',
  });
  rerender(null);
  vi.advanceTimersByTime(4000);
  fireEvent.keyDown(document.body);
  expect(onDismiss).not.toHaveBeenCalled();
});
