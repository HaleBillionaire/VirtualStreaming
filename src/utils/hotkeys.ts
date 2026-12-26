import type { VTuberCharacter } from '../types/vtuber';

/** Returns a normalized hotkey string like "Shift+1", "F1", or "P" from a KeyboardEvent. */
export function formatHotkeyFromEvent(e: KeyboardEvent): string | null {
  if (['Shift', 'Control', 'Alt', 'Meta', 'Escape'].includes(e.key)) {
    return null;
  }

  const parts: string[] = [];
  if (e.ctrlKey) parts.push('Ctrl');
  if (e.altKey) parts.push('Alt');
  if (e.shiftKey) parts.push('Shift');

  let mainKey = '';
  if (e.code.startsWith('Digit')) {
    mainKey = e.code.slice(5); // '0'..'9' even when Shift turns '1' into '!'
  } else if (e.code.startsWith('Key')) {
    mainKey = e.code.slice(3).toUpperCase();
  } else if (e.code.startsWith('Numpad') && e.code.length === 7) {
    mainKey = `Num${e.code.slice(6)}`;
  } else if (e.key.length === 1) {
    mainKey = e.key === ' ' ? 'Space' : e.key.toUpperCase();
  } else {
    mainKey = e.key;
  }

  parts.push(mainKey);
  return parts.join('+');
}

/** Returns the effective appear/disappear hotkey for a character (custom or default Shift+1..9). */
export function getCharacterToggleHotkey(char: VTuberCharacter, index: number): string {
  if (char.toggleHotkey && char.toggleHotkey.trim().length > 0) {
    return char.toggleHotkey.trim();
  }
  return index < 9 ? `Shift+${index + 1}` : '';
}

/** Matches a KeyboardEvent against a saved hotkey label like "Shift+1", "F2", or "N". */
export function matchesHotkey(e: KeyboardEvent, binding: string | undefined): boolean {
  if (!binding) return false;
  const pressed = formatHotkeyFromEvent(e);
  if (!pressed) return false;
  return pressed.toLowerCase() === binding.trim().toLowerCase();
}
