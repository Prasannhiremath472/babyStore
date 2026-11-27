import { useEffect, useState } from 'react';

// Tablet and up (Tailwind's md breakpoint). Below this the admin sidebar becomes a slide-in drawer.
const QUERY = '(min-width: 768px)';

export function useIsDesktop(): boolean {
  const [matches, setMatches] = useState(() => (typeof window === 'undefined' ? true : window.matchMedia(QUERY).matches));
  useEffect(() => {
    const mq = window.matchMedia(QUERY);
    const onChange = () => setMatches(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return matches;
}
