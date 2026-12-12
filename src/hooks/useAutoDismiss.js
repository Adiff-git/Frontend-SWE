import { useEffect, useEffectEvent } from 'react';

export default function useAutoDismiss({
  notice,
  onDismiss,
  ignoreSelector,
  interactionEvent = 'pointerdown',
  duration = 4000,
  interactionDelay = 100,
}) {
  const dismiss = useEffectEvent(onDismiss);

  useEffect(() => {
    if (!notice) return;

    function handleInteraction(event) {
      if (ignoreSelector && event.target.closest?.(ignoreSelector)) return;
      dismiss();
    }

    const timer = setTimeout(() => dismiss(), duration);
    const interactionTimer = setTimeout(() => {
      document.addEventListener(interactionEvent, handleInteraction);
      document.addEventListener('keydown', handleInteraction);
    }, interactionDelay);

    return () => {
      clearTimeout(timer);
      clearTimeout(interactionTimer);
      document.removeEventListener(interactionEvent, handleInteraction);
      document.removeEventListener('keydown', handleInteraction);
    };
  }, [notice, ignoreSelector, interactionEvent, duration, interactionDelay]);
}
