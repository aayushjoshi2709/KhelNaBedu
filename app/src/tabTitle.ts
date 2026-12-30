// The browser tab says what is waiting while the page is out of sight: a turn or
// an arrival sends no push, and not everyone has pushes on.
import { useEffect } from 'react';
import { Platform } from 'react-native';

const NAME = 'KhelNaBedu';

// off: a page that keeps a title of its own.
export function useTabTitle(reason: string, off = false) {
  useEffect(() => {
    if (off || Platform.OS !== 'web' || typeof document === 'undefined') return;
    const write = () => {
      document.title = document.hidden && reason ? `${reason} · ${NAME}` : NAME;
    };
    write();
    document.addEventListener('visibilitychange', write);
    return () => {
      document.removeEventListener('visibilitychange', write);
      document.title = NAME;
    };
  }, [reason, off]);
}
