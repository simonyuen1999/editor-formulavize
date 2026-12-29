# Editor Undo / Redo

This document describes how Undo and Redo work in the editor panel.

## Implementation

Undo/redo is provided by CodeMirror's history extension from
`@codemirror/commands`, not by a custom change counter. The extension is created
in [src/components/TextEditor.vue](src/components/TextEditor.vue):

```ts
const historyCompartment = new Compartment();

// ...
historyCompartment.of(history()),
```

The history extension lives in a CodeMirror `Compartment` so that replacing the
whole document can reset it. Replacing the document does not create undoable
edits that map onto the previous document's text.

The editor also includes `historyKeymap`, so the standard keyboard shortcuts
(undo/redo) invoke the same CodeMirror commands as the Edit menu.

The Edit menu's Undo/Redo items call the exposed `undo()` and `redo()` methods
in `TextEditor.vue`, which forward to CodeMirror's `undo` and `redo` commands.

## Current configuration

The editor currently calls `history()` with no options, so the CodeMirror
defaults apply:

| Option          | Current value | Meaning                                                                            |
| --------------- | ------------- | ---------------------------------------------------------------------------------- |
| `minDepth`      | `100`         | Minimum number of history events kept in each history branch (undo and redo).      |
| `newGroupDelay` | `500` ms      | Maximum time between adjacent edits for them to be grouped into one undo step.     |
| `joinToEvent`   | default       | Joins adjacent changes if they touch ranges changed by the previous history event. |

### Practical depth

- Each direction has its own history branch: **done** (undo stack) and
  **undone** (redo stack).
- The **minimum** retained depth is 100 events per branch.
- CodeMirror trims history in batches, so a branch can temporarily hold slightly
  more than 100 events before old ones are discarded. In a measurement with 200
  isolated edits, the undo stack retained 105 events.
- In practice, treat this as **about 100 undo steps (up to roughly 120 before
  trimming)**. The redo branch uses the same limit.
- `newGroupDelay` means 100 steps is not 100 keystrokes. Continuous typing or
  deleting within 500 ms that touches adjacent ranges is merged into a single
  undo step. Pausing, moving to another location, or using a non-joinable
  operation starts a new step.

## What is stored

- History keeps two branches of events: done and undone.
- Each event stores **change sets and their inverses**, not a complete copy of
  the document for every step.
- There is no byte-based limit. The bound is the number of history events.
  Memory use depends on the size of the changes; a large paste or deletion is
  one event but stores a correspondingly large change set.
- The history extension also records selection information used while
  navigating history.

## Undo/redo behavior

- Undo pops an event from the done branch, reverts its changes, and moves it to
  the undone branch.
- Redo pops an event from the undone branch, reapplies its changes, and moves it
  back to the done branch.
- Making a new edit after undoing clears the redo branch.
- Undo/redo commands focus the editor after running.

## Programmatic writes and history resets

Programmatic writes are deliberately kept out of the undo history.

### Not recorded in history

`programmaticWriteAnnotations` in `TextEditor.vue` contains:

```ts
const programmaticWriteAnnotations = [
  bypassWriteProtection.of(true),
  Transaction.addToHistory.of(false),
];
```

This is used by:

- `setEditorText(text)`
- `setTutorialHeaderText(text)`
- `setExamplesText(text)`

These cover the startup example, New/Open loading a file, restoring the editor
when leaving tutorial mode, and tutorial header/example animation. Those
writes cannot be undone.

### History reset

`setEditorText` also calls `clearEditorHistory()`, which cycles the history
compartment:

```ts
this.editorView.dispatch({
  effects: historyCompartment.reconfigure([]),
});
this.editorView.dispatch({
  effects: historyCompartment.reconfigure(history()),
});
```

As a result, after **New**, **Open**, the startup sample, or any other complete
document replacement, undo history starts fresh. Opening a file or creating a
new file does not allow undoing back into the previous document.

## Changing the limits

To change the limits, pass options to `history()` in
`src/components/TextEditor.vue`, for example:

```ts
history({ minDepth: 500, newGroupDelay: 500 });
```

`minDepth` controls how many events are kept; `newGroupDelay` controls grouping
in milliseconds. Keep the value in the same `history()` call used both for the
initial state and in `clearEditorHistory()` so a history reset keeps the chosen
settings.

## Inspecting the current depth

CodeMirror exports `undoDepth(state)` and `redoDepth(state)` from
`@codemirror/commands`, which can be used to inspect or display the current
number of available undo/redo steps. They report the number of change events in
each branch after accounting for a leading selection-only event.
