import { useEffect } from 'react';

/**
 * True when the event came from somewhere the user is typing.
 *
 * Every global single-key shortcut has to check this, or pressing "n" in a task
 * title opens a new-task dialog instead of writing the letter. Exported because
 * feature-local key handlers need the same guard.
 */
export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

export interface Hotkey {
  /** Single character, or a named key like 'Escape'. Compared case-insensitively. */
  key: string;
  /** Requires Cmd on Apple platforms, Ctrl elsewhere. */
  mod?: boolean;
  shift?: boolean;
  /**
   * Allow the shortcut to fire while an input has focus. Only safe for
   * modifier combinations — a bare letter must never set this.
   */
  allowInInput?: boolean;
  handler: (event: KeyboardEvent) => void;
}

/**
 * Binds document-level keyboard shortcuts.
 *
 * One listener for the whole set rather than one per shortcut, so ordering is
 * explicit and there is a single place that decides when typing wins.
 */
export function useHotkeys(hotkeys: Hotkey[], enabled = true) {
  useEffect(() => {
    if (!enabled) return;

    function onKeyDown(event: KeyboardEvent) {
      // A key that is still composing (IME) is not a shortcut.
      if (event.isComposing) return;

      for (const hotkey of hotkeys) {
        if (event.key.toLowerCase() !== hotkey.key.toLowerCase()) continue;

        const modPressed = event.metaKey || event.ctrlKey;
        if (Boolean(hotkey.mod) !== modPressed) continue;
        if (Boolean(hotkey.shift) !== event.shiftKey) continue;
        if (!hotkey.allowInInput && isTypingTarget(event.target)) continue;

        event.preventDefault();
        hotkey.handler(event);
        return;
      }
    }

    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [hotkeys, enabled]);
}
