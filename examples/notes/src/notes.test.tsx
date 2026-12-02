import { createStorage } from "chouquette";
import { render, screen, user } from "chouquette/test";
import { beforeEach, expect, test } from "vitest";
import { Notes } from "./notes";

// localStorage as the host keeps it, in memory: what was saved survives a
// new render, as it survives a restart.
let saved: string | null = null;
beforeEach(() => {
  saved = null;
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    get: () => createStorage({ load: () => saved, save: text => void (saved = text) }),
  });
});

const title = () => screen.getByRole("textbox", { name: "Title" });
const body = () => screen.getByRole("textbox", { name: "Body" });

test("a new note is edited, listed and kept across restarts", async () => {
  render(<Notes />);
  expect(screen.getByText("No notes yet")).toBeVisible();
  await user.click(screen.getByRole("button", { name: "New note" }));
  await user.fill(title(), "Groceries");
  await user.fill(body(), "Milk and eggs");
  expect(screen.getByRole("button", { name: "Open Groceries" })).toBeVisible();

  render(<Notes />);
  expect(title()).toHaveValue("Groceries");
  expect(body()).toHaveValue("Milk and eggs");
});

test("Ctrl+N makes a note", async () => {
  render(<Notes />);
  await user.keystroke("ctrl-n");
  await user.keystroke("ctrl-n");
  expect(screen.getAllByRole("button", { name: "Open Untitled" })).toHaveLength(2);
});

test("the preview sets **bold** and `code` inline", async () => {
  render(<Notes />);
  await user.click(screen.getByRole("button", { name: "New note" }));
  await user.fill(body(), "Run **npm test** with `--watch` first");
  const preview = screen.getByLabelText("Preview").node;
  expect(preview.c).toEqual([
    "Run ",
    expect.objectContaining({ t: "strong", c: ["npm test"] }),
    " with ",
    expect.objectContaining({ t: "code", c: ["--watch"] }),
    " first",
  ]);
});

test("deleting asks first, and keeps the note on cancel", async () => {
  const { host } = render(<Notes />);
  await user.click(screen.getByRole("button", { name: "New note" }));
  await user.fill(title(), "Draft");

  host.answers["dialog.confirm"] = false;
  await user.click(screen.getByRole("button", { name: "Delete" }));
  expect(host.calls.at(-1)).toEqual({
    call: "dialog.confirm",
    args: { message: "Delete “Draft”?", kind: "warning", ok: "Delete" },
  });
  expect(screen.getByRole("button", { name: "Open Draft" })).toBeVisible();

  host.answers["dialog.confirm"] = true;
  await user.click(screen.getByRole("button", { name: "Delete" }));
  expect(screen.getByText("No notes yet")).toBeVisible();
});
