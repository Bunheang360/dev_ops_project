import { Kbd } from '@/components/ui/kbd';
import { modKey } from '@/lib/platform';
import { Dialog, DialogContent } from '@/components/ui/primitives';
import { useCommandPalette } from './command-store';

const GROUPS: { heading: string; rows: { keys: string[]; label: string }[] }[] = [
  {
    heading: 'Anywhere',
    rows: [
      { keys: [modKey, 'K'], label: 'Open the command palette' },
      { keys: ['?'], label: 'Show this list' },
      { keys: ['Esc'], label: 'Close the open dialog' },
    ],
  },
  {
    heading: 'Board',
    rows: [
      { keys: ['/'], label: 'Focus the board filter' },
      { keys: ['Enter'], label: 'Open the focused task' },
      { keys: ['Space'], label: 'Pick up a task, then arrow keys to move it' },
    ],
  },
  {
    heading: 'Task',
    rows: [
      { keys: ['J'], label: 'Next task' },
      { keys: ['K'], label: 'Previous task' },
      { keys: ['Shift', '↵'], label: 'New line in a comment' },
    ],
  },
];

/** The `?` cheat-sheet. Shortcuts nobody can discover may as well not exist. */
export function ShortcutsDialog() {
  const { shortcutsOpen, setShortcutsOpen } = useCommandPalette();

  return (
    <Dialog open={shortcutsOpen} onOpenChange={setShortcutsOpen}>
      <DialogContent
        title="Keyboard shortcuts"
        description="Everything here works without reaching for the mouse."
        className="max-w-lg"
      >
        <div className="space-y-5">
          {GROUPS.map((group) => (
            <section key={group.heading}>
              <h3 className="type-caps text-[11.5px] text-muted">{group.heading}</h3>
              <ul className="mt-2 space-y-1.5">
                {group.rows.map((row) => (
                  <li key={row.label} className="flex items-center justify-between gap-4 text-sm">
                    <span>{row.label}</span>
                    <span className="flex shrink-0 items-center gap-1">
                      {row.keys.map((key) => (
                        <Kbd key={key}>{key}</Kbd>
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
