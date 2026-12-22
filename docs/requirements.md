# Todo-list app: requirements

Status: final, agreed with the tech lead on 2026-12-22. Technical design: [system-design.md](system-design.md).

## Goal

A fullstack todo-list app with a simple, friendly interface, backed by an API that performs create, read, update and delete operations on tasks. It succeeds if a first-time user can add, complete, edit and delete a task without instructions, and still finds their tasks after a page reload.

## Users

One person managing their own list on a computer, with a layout that also works at phone size. The app runs only on that computer, so a real phone cannot open it. There are no accounts: anyone using that computer can see the list.

## In scope

- A single screen where the user can list, add, edit, complete/reopen and delete tasks.
- An API providing the same operations. It enforces the title rules itself, whatever the client does.
- A task has a **title** and a **completed** status. Anything else stored is a technical matter.

Additions beyond bare CRUD, and why:

| Addition | Reason |
|---|---|
| Completed status | Without it, this is a list of notes rather than a todo list. |
| Loading, empty and error states | Without them, a slow or failed request looks like an empty list or lost data. |
| Delete confirmation | Deletion is permanent and easy to trigger by accident, especially on a touch screen. |

## Out of scope

Login, multiple users or lists, sharing, descriptions, due dates, reminders, priorities, tags, search, filters, manual sorting, bulk actions, undo/trash, pagination, offline use, real-time sync, dark theme, translations, access from other devices (including a real phone), and production deployment.

## Title rules (create and edit)

- **R1** Leading and trailing whitespace is removed before validating and saving.
- **R2** After trimming, the title must have 1 to 120 characters, counted as Unicode code points. A simple emoji counts as one; combined emoji (families, flags, skin tones) count as several. Empty and whitespace-only titles are rejected.
- **R3** Duplicate titles are allowed ("Buy milk" can recur). Each is an independent task.
- **R4** Titles are plain text: `<b>hi</b>`, accents and emoji are displayed exactly as typed.

## User stories

**US-1 View my tasks.** As a user, I want to see all my tasks so I know what is left to do.
1. Opening the app shows every saved task, newest first. Completing or editing a task does not move it.
2. While the list loads, a loading indicator is shown, not the empty message.
3. With no tasks, a friendly message invites the user to add the first one.
4. If loading fails, an error message and a "Try again" button are shown, not the empty message. Retrying successfully shows the list.
5. Tasks and their status survive a page reload and a back-end restart.
6. Adding becomes available once the list has loaded, so a late response cannot hide a new task.

**US-2 Add a task.** As a user, I want to add a task quickly so I don't forget it.
1. Typing a valid title and pressing Enter or the Add button shows the task at the top as not completed, then clears the field and keeps focus in it.
2. An empty or whitespace-only title creates nothing and shows a message next to the field.
3. A 120-character title is accepted. A longer one is not saved, and the user is told the limit; text is never silently cut.
4. Submitting twice quickly (double click or Enter) creates one task.
5. Adding a title that already exists creates a second, independent task.

**US-3 Complete or reopen a task.** As a user, I want to mark tasks as done so I can see my progress.
1. One click or tap toggles the status, and it persists after a reload.
2. Completed tasks remain in the list and are distinguished by more than colour (checked box and struck-through title).

**US-4 Edit a task.** As a user, I want to correct a title without recreating the task.
1. Editing starts with the current title filled in. Enter or Save stores it; Escape or Cancel restores the original.
2. The title rules apply. An invalid title shows a message, keeps edit mode open and leaves the saved title unchanged.
3. Editing the title does not change the completed status.

**US-5 Delete a task.** As a user, I want to remove tasks I no longer need.
1. Delete asks for confirmation. Confirming removes only that task, and it stays gone after a reload; cancelling changes nothing.
2. Deleting the last task shows the empty message.

**US-6 Understand failures.** As a user, I want to know when something was not saved.
1. If adding, editing, completing or deleting fails, a plain-language message appears (no codes or stack traces), and the list stays as the API last confirmed it.
2. Text typed in an add or edit field is kept after a failure, so the user can retry. The exception is editing a task that no longer exists (criterion 3).
3. Changing or deleting a task that no longer exists (e.g. deleted in another tab) tells the user so and removes it from the list.

**US-7 Use it at any screen size, by keyboard or with assistive technology.**
1. At 320 px width there is no horizontal scrolling, all actions are visible without hover, and a 120-character title without spaces wraps.
2. Touch targets are at least 44 x 44 px.
3. Every action works by keyboard alone, with visible focus. After an edit or delete, focus moves to a sensible place, not to the top of the page.
4. Every control has an accessible name; per-task controls include the task title (e.g. "Delete Buy milk"). Errors are announced to screen readers.
5. Text contrast meets WCAG 2.1 AA, and an automated accessibility check reports no serious or critical issues.

**US-8 Operate on tasks through the API.** As an API client, I want predictable CRUD operations.
1. A client can create a task, list all tasks, read one, update its title and/or status, and delete it.
2. Requests breaking the title rules, or malformed ones, are rejected with a client error stating the problem, and nothing is changed.
3. Reading, updating or deleting an unknown task returns "not found".
4. Error responses share one format and expose no internal details. URLs the web server cannot parse (e.g. `/api/tasks/%zz`) may get its own 400 page instead of the shared format, still without internal details.

## Done when

All criteria above pass QA, automated tests on both sides cover the main flows and title rules, and someone new can run the app locally from written instructions.

## Decisions agreed with the tech lead

| # | Topic | Decision |
|---|---|---|
| Q1 | Storage | Tasks are stored on disk by an embedded database, with nothing for the user to install. A saved task survives even if the back end is killed right after saving. |
| Q2 | Title length | 120 Unicode code points, counted after trimming, on both sides (R2). |
| Q3 | Pagination | None: the whole list is returned. QA checks that it stays usable with 200 tasks. |
| Q4 | Two tabs, same task | The last save wins, per field: renaming in one tab does not undo completing in another. |
| Q5 | Where it runs | Only on the user's computer; other devices cannot reach it. Phone layout is checked by emulation. Opening it to other devices needs a stakeholder decision on access. |
| Q6 | Create React App | Kept. Migration would be a separate proposal. |
