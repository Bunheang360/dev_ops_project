import { create } from 'zustand';

/**
 * Open/closed state for the command palette and the shortcut cheat-sheet.
 *
 * Lives in a store rather than in the palette component because the trigger is
 * everywhere: the header button, the global hotkey, and any feature that wants
 * to hand the user to a search. Same pattern as the upgrade dialog.
 */
interface CommandState {
  isOpen: boolean;
  shortcutsOpen: boolean;
  open: () => void;
  close: () => void;
  toggle: () => void;
  openShortcuts: () => void;
  setShortcutsOpen: (open: boolean) => void;
}

export const useCommandPalette = create<CommandState>((set) => ({
  isOpen: false,
  shortcutsOpen: false,
  open: () => set({ isOpen: true }),
  close: () => set({ isOpen: false }),
  toggle: () => set((s) => ({ isOpen: !s.isOpen })),
  // Opening the cheat-sheet closes the palette; two stacked dialogs fight over
  // the focus trap.
  openShortcuts: () => set({ shortcutsOpen: true, isOpen: false }),
  setShortcutsOpen: (shortcutsOpen) => set({ shortcutsOpen }),
}));
