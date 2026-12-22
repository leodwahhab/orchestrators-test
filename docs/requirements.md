# Todo List: Requirements

Status: scope agreed. Technical design and API contract: [architecture.md](architecture.md). Work breakdown: [tasks.md](tasks.md).

## 1. Goal

> "create a fullstack todo-list app. the visual interface must be simple and friendly, while the backend consists of an api that executes crud operations."

One person can write down tasks, see what is left, and tick them off, on a single uncluttered page. Every change goes through the back-end API, which is the source of truth.

A **task** has an identifier, a title and a completed flag. Nothing else is needed for this version.

## 2. User stories

**US-1 Create a task.** As a user, I want to add a task quickly so that I don't forget it.
- AC1.1 Typing a valid title and pressing Enter or the Add button adds the task, not completed, at the top of the list, without a page reload.
- AC1.2 After success, the input is cleared and keeps focus, so another task can be typed.
- AC1.3 An invalid title (section 3) is not saved; a message next to the input says why, and the typed text is kept.
- AC1.4 Activating Add repeatedly while a save is in progress creates only one task. This covers double submission only: retrying after a lost connection may create a duplicate.

**US-2 See my tasks.** As a user, I want to see all my tasks so that I know what I have to do.
- AC2.1 Opening the page shows all saved tasks, newest first. Editing or completing a task does not change its position.
- AC2.2 Completed tasks are distinguishable by more than colour (e.g. checked box and strikethrough).
- AC2.3 After a page reload or a back-end restart, the list shows the same tasks, titles and completed states.
- AC2.4 A title of maximum length, including one with no spaces, wraps and does not break the layout.

**US-3 Edit a task.** As a user, I want to change a task's title so that I can fix or clarify it.
- AC3.1 Each task has an Edit action that opens its current title for editing in place, with focus in the field.
- AC3.2 Enter or Save stores the new title; Escape or Cancel restores the original and saves nothing.
- AC3.3 An invalid title is not saved; a message is shown and the field stays open with the typed text.
- AC3.4 Editing the title does not change the completed state, even if that was changed in another tab.

**US-4 Complete or uncomplete a task.** As a user, I want to tick a task off, and undo that, so that I can track progress.
- AC4.1 One click or tap on the task's checkbox toggles its completed state, in both directions.
- AC4.2 Toggling does not change the title, even if that was changed in another tab.

**US-5 Delete a task.** As a user, I want to remove a task I no longer need.
- AC5.1 Each task has a Delete action that asks for confirmation, inside the task's row, before deleting.
- AC5.2 Confirming removes only that task, permanently: it is still gone after a reload. Cancelling changes nothing.

**US-6 Focus on what is left** (the only extra). As a user, I want to filter my tasks so that finished ones don't get in the way.
- AC6.1 Filters All (default), Active and Completed show only matching tasks, and the selected filter is visibly indicated.
- AC6.2 Once the list has loaded, a count of active tasks is shown for the whole list, regardless of filter, and is correct after every change ("0 tasks left", "1 task left", "2 tasks left").
- AC6.3 Under Active or Completed, a task that no longer matches after being toggled leaves the view.
- AC6.4 The filter resets to All on page reload.
- AC6.5 Adding a task while Completed is selected switches the filter to All, so the new task is visible. Under All or Active, the filter does not change.

## 3. Validation rules and limits

| Rule | Detail |
|---|---|
| Title required | Leading and trailing whitespace is removed before saving; an empty result is rejected. Inner spaces are kept. |
| Title length | 1 to 120 characters after trimming, counted as Unicode code points. 120 is accepted, 121 is rejected. A simple emoji counts as 1; combined emoji (families, flags, skin tones) count as more. |
| Title content | Any language, accents, emoji and symbols. Always displayed as plain text: `<b>hi</b>` appears literally. |
| Duplicates | Allowed. |
| Completed | New tasks are always not completed. When updating, only true or false is a valid value; an omitted or null value leaves it unchanged. |
| Identifier | Set by the back end; the client cannot change it. |

- The API enforces every rule itself, even when the UI is bypassed. Rejected requests change no data. Title errors state the exact reason; malformed requests may get a generic one.
- Reading, editing or deleting a task that does not exist returns a "not found" error, distinct from a validation error.
- API errors never expose stack traces or internal details.
- Expected volume is up to about 200 tasks, all returned at once. No task-count limit is enforced.
- If two tabs change the same task, the last save wins for each field.
- The app is for local use only: neither server is reachable from other devices.

## 4. Empty, loading and error states

| Situation | Expected behaviour |
|---|---|
| No tasks at all | Friendly message inviting the user to add the first task, whichever filter is selected. |
| Tasks exist, but none match the filter | Message specific to the filter (e.g. "No completed tasks yet"), not the first-use message. |
| Initial load | Loading indicator. The empty message must not appear before loading finishes. |
| Initial load fails | Plain-language message with a Try again action. Never shown as an empty list. |
| Create, edit, toggle or delete fails | Plain-language message; the list shows the last state the server confirmed to this tab; typed text is kept for retry. |
| Task no longer exists (e.g. deleted in another tab) | Message saying so, and the task leaves the list. |

## 5. Accessibility and responsiveness

- Every action works by keyboard alone, with visible focus and a logical order. When a task leaves the view (deleted, not found, or filtered out after a toggle), focus moves to a nearby visible task, or to the add field if none remain.
- Every control has an accessible name; per-task controls identify their task (e.g. "Delete Buy milk").
- Errors and loading status are announced to screen readers.
- Text and control contrast meets WCAG 2.1 AA, checked by QA in a real browser.
- Usable from 320 px wide to desktop with no horizontal scrolling. Controls are at least 44 x 44 px at phone width, and no action depends on hover. "Phone" means an emulated 320 px touch viewport, since the app is local-only.
- Targets current Chrome, Edge, Firefox and Safari. Safari is not verified, as the squad works on Windows. UI text is in English.

## 6. Out of scope

- Login, accounts, multi-user, sharing, access from other devices
- Descriptions, dates (including showing when a task was created), priorities, tags, subtasks, attachments, multiple lists
- Search, custom sorting, drag-and-drop, pagination
- Bulk actions ("clear completed"), undo, trash
- Reminders, offline use, live sync between tabs, duplicate protection across network retries
- Dark mode, translations, native apps
- Production deployment, CI pipelines

## 7. Definition of done

All acceptance criteria pass; the main API and UI behaviours have automated tests; front end and back end start locally from documented commands.

## 8. Resolved questions

"Tech Lead" answers come from architecture.md. "PM" answers are product decisions, also reflected there.

| # | Question | Answer | Source |
|---|---|---|---|
| Q1 | Must tasks survive a back-end restart? | Yes, using an embedded H2 file with nothing to install. | Tech Lead |
| Q2 | Filter in the UI or through the API? | In the UI. The API already returns the whole list, so the contract does not change. | PM |
| Q3 | How are 120 characters counted? | Unicode code points after trimming, by the same rule in UI and API. | Tech Lead |
| Q4 | What if the same task is edited in two tabs? | Last save wins, per field. | Tech Lead |
| Q5 | Is a native browser dialog acceptable for delete confirmation? | Not used: confirmation is inside the row. | Tech Lead |
| Q6 | Does anything cost much more than it appears? | Real phones and protection against network-retry duplicates do, so both are excluded. US-6 stays: it is a small, UI-only addition. | Tech Lead; US-6 by PM |
| Q7 | Is a creation time needed? | No. Order comes from the identifier and no story shows a date. | Tech Lead, accepted by PM |
