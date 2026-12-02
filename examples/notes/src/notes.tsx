import { dialog, useKeymap } from "chouquette";
import { type ReactNode, useEffect, useState } from "react";

type Note = { id: number; title: string; body: string };

const KEY = "notes";

function load(): Note[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "[]");
  } catch {
    return [];
  }
}

/** `**bold**` and `` `code` `` as inline elements, the rest as text. */
function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`)/).map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**")) return <strong key={i}>{part.slice(2, -2)}</strong>;
    if (part.startsWith("`") && part.endsWith("`")) return <code key={i}>{part.slice(1, -1)}</code>;
    return part;
  }).filter(part => part !== "");
}

/**
 * Notes kept in localStorage: a list, an editor, and a preview whose bold
 * and code flow inline. Ctrl+N (Cmd+N) makes one; deleting asks first.
 */
export function Notes() {
  const [notes, setNotes] = useState<Note[]>(load);
  const [selected, setSelected] = useState<number | null>(() => notes[0]?.id ?? null);
  const note = notes.find(n => n.id === selected);

  useEffect(() => localStorage.setItem(KEY, JSON.stringify(notes)), [notes]);

  function create() {
    const id = Math.max(0, ...notes.map(n => n.id)) + 1;
    setNotes(n => [...n, { id, title: "Untitled", body: "" }]);
    setSelected(id);
  }
  useKeymap("ctrl-n", create);
  useKeymap("cmd-n", create);

  const edit = (change: Partial<Note>) => setNotes(n => n.map(x => (x.id === selected ? { ...x, ...change } : x)));

  async function remove(note: Note) {
    if (!(await dialog.confirm(`Delete “${note.title}”?`, { kind: "warning", ok: "Delete" }))) return;
    const rest = notes.filter(n => n.id !== note.id);
    setNotes(rest);
    setSelected(rest[0]?.id ?? null);
  }

  return (
    <div className="size-full flex-row bg-background text-foreground">
      <nav aria-label="Notes" className="w-[220px] flex-none flex-col gap-1 p-3 border-r border-border">
        <button className="flex-row items-center gap-1 px-3 py-1 rounded-md bg-primary text-primary-foreground" onClick={create}>
          <icon name="plus" className="size-4" />
          <text>New note</text>
        </button>
        {notes.map(n => (
          <button
            key={n.id}
            aria-label={`Open ${n.title}`}
            className={`px-3 py-1 rounded-md ${n.id === selected ? "bg-muted" : ""}`}
            onClick={() => setSelected(n.id)}
          >
            {n.title}
          </button>
        ))}
      </nav>
      {note ? (
        <main className="flex-1 flex-col gap-3 p-4">
          <div className="flex-row items-center gap-2">
            <input aria-label="Title" className="flex-1 text-lg font-semibold" value={note.title} onChange={e => edit({ title: e.target.value })} />
            <button className="flex-row items-center gap-1 px-2 text-sm" onClick={() => remove(note)}>
              <icon name="trash" className="size-4 text-[#dc2626]" />
              <text>Delete</text>
            </button>
          </div>
          <textarea aria-label="Body" className="h-[160px] flex-none" value={note.body} onChange={e => edit({ body: e.target.value })} />
          <p aria-label="Preview" className="text-sm leading-relaxed">
            {inline(note.body)}
          </p>
        </main>
      ) : (
        <main className="flex-1 items-center justify-center">
          <text className="text-muted-foreground">No notes yet</text>
        </main>
      )}
    </div>
  );
}
