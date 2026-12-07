import { useCallback, useEffect, useRef, useState } from 'react';
import { IDLE_TIMEOUT_MS, IDLE_WARNING_MS, getLastActivity, touchActivity } from './auth';

const ACTIVITY_EVENTS = ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart', 'click'] as const;

// Signs the user out after IDLE_TIMEOUT_MS without activity. Elapsed time is measured from a timestamp,
// so a sleeping laptop or throttled background tab still expires correctly on wake.
export function useIdleTimeout(active: boolean, onTimeout: () => void) {
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const warningRef = useRef(false);
  const lastWrite = useRef(0);
  const onTimeoutRef = useRef(onTimeout);
  onTimeoutRef.current = onTimeout;

  const stayActive = useCallback(() => {
    warningRef.current = false;
    setSecondsLeft(null);
    touchActivity();
  }, []);

  useEffect(() => {
    if (!active) { warningRef.current = false; setSecondsLeft(null); return; }
    if (!getLastActivity()) touchActivity();

    // While the warning is showing, only the explicit "Stay signed in" button extends the session
    const onActivity = () => {
      if (warningRef.current) return;
      const now = Date.now();
      if (now - lastWrite.current < 1000) return;
      lastWrite.current = now;
      touchActivity(now);
    };
    ACTIVITY_EVENTS.forEach(e => window.addEventListener(e, onActivity, { passive: true }));

    const tick = () => {
      const idle = Date.now() - getLastActivity();
      if (idle >= IDLE_TIMEOUT_MS) {
        warningRef.current = false;
        setSecondsLeft(null);
        onTimeoutRef.current();
      } else if (idle >= IDLE_TIMEOUT_MS - IDLE_WARNING_MS) {
        warningRef.current = true;
        setSecondsLeft(Math.ceil((IDLE_TIMEOUT_MS - idle) / 1000));
      } else if (warningRef.current) {
        // activity recorded elsewhere (another tab sharing this session) cancelled the warning
        warningRef.current = false;
        setSecondsLeft(null);
      }
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => {
      ACTIVITY_EVENTS.forEach(e => window.removeEventListener(e, onActivity));
      window.clearInterval(id);
    };
  }, [active]);

  return { secondsLeft, stayActive };
}
