// Says a line aloud to a screen reader, for news that appears without being
// focused: a turn that has come round, a message, a toast.
import { AccessibilityInfo, Platform } from 'react-native';

// react-native-web does nothing for announceForAccessibility, so the web keeps
// one hidden live line of its own.
let line: HTMLElement | undefined;

export function announce(text: string) {
  if (Platform.OS !== 'web') return AccessibilityInfo.announceForAccessibility(text);
  if (typeof document === 'undefined') return;
  if (!line) {
    line = document.createElement('div');
    line.setAttribute('role', 'status');
    line.setAttribute('aria-live', 'polite');
    Object.assign(line.style, { position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clipPath: 'inset(50%)', whiteSpace: 'nowrap' });
    document.body.appendChild(line);
  }
  // Emptied first, or the same words twice running are not said again.
  const at = line;
  at.textContent = '';
  setTimeout(() => (at.textContent = text), 100);
}
