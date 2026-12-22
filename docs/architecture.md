# Todo-list app: architecture

Implements [requirements.md](requirements.md); work is split in [tasks.md](tasks.md). Section 2 is the contract between the two sides: change it here first, never in only one codebase. "Verified" means tried in a throwaway copy of the skeletons on this machine (Boot 4.2.1, JDK 25, Node 26).

## 1. Decisions

| Topic | Decision | Reason |
|---|---|---|
| Storage | H2 2.5 in file mode, `back-end/data/` | Embedded, nothing to install, survives a restart (verified). |
| Data access | `spring-boot-starter-jdbc` with `JdbcClient` and `schema.sql` | One table and five statements do not justify JPA or Flyway. Add Flyway at the first schema change. |
| Validation | One hand-written class, no validation starter | The rule needs a specific trim and code-point count, which `@Size` does not provide. |
| Front-end | `fetch`, React state, plain CSS; no new packages | One screen. |
| Dev connection | CORS, not the CRA proxy | With `HOST=127.0.0.1`, the `proxy` field stops the dev server from starting (`allowedHosts[0]` error, verified). |

New Maven dependencies, both versioned by the Boot 4.2.1 BOM: `org.springframework.boot:spring-boot-starter-jdbc` and `com.h2database:h2` (scope `runtime`). The existing test starters are enough.

**Answers to the questions in requirements section 8**

- **Q1** Yes, tasks survive a restart in an H2 file (AC2.3). `WRITE_DELAY=0` in the URL also protects a save from a hard kill: with H2's default 500 ms delay, 2 of 5 acknowledged saves were lost; with 0, none were (verified).
- **Q2** Filter in the UI; the API has no filter parameter. Design in section 4.
- **Q3** Count **Unicode code points** after trimming. 😀 counts as 1; emoji built from several code points (families, flags, skin tones) count as more.
- **Q4** Last save wins, **per field**: renaming in one tab does not undo completing in another (AC3.4, AC4.2).
- **Q5** No native dialog; confirmation is inside the row (AC5.1).
- **Q6** Real phones and protection against network-retry duplicates cost much more than they appear, so both are out. US-6 is cheap.
- **Q7** No creation time; `id` gives the order.

**Agreed clarifications**

1. "Phone" means an emulated 320 px touch viewport, since both servers listen only on 127.0.0.1.
2. AC1.4 covers double submission only. Retrying after a lost connection may create a duplicate.
3. After a failure, the list shows the last state the server confirmed to this tab. We do not update optimistically or refetch.
4. QA checks contrast in a real browser, because jsdom cannot measure it. No package is added for it.
5. Titles are displayed as typed after trimming; inner spaces are kept.
6. CRA stays: install, test, build and start work on Node 26. Its dependencies are unmaintained, so plan a migration separately.

## 2. API contract

Default base URL `http://127.0.0.1:8080` (section 5 shows how to change it). Requests with a body send `Content-Type: application/json`.

A task always has exactly these fields: `{"id": 7, "title": "Buy milk", "completed": false}`. `id` is a positive integer assigned by the server and never reused. Ids may skip numbers, for example after a hard kill.

| Method and path | Request body | Success | Errors |
|---|---|---|---|
| `GET /api/tasks` | none | `200`, array of tasks ordered by `id` descending; `[]` if empty | |
| `GET /api/tasks/{id}` | none | `200`, task | 400, 404 |
| `POST /api/tasks` | `{"title": "Buy milk"}` | `201`, created task with `completed: false` | 400 |
| `PATCH /api/tasks/{id}` | `{"title": "Buy bread"}`, `{"completed": true}` or both | `200`, full updated task | 400, 404 |
| `DELETE /api/tasks/{id}` | none | `204`, no body | 400, 404 |

Request rules:

- **Title:** trim first, then require 1 to 120 code points. Responses contain the trimmed title.
- **POST:** a missing or `null` title gets the "Title is required." error. A boolean or null `completed` is ignored; any other type returns 400.
- **PATCH:** a missing or `null` field counts as not sent and is left unchanged. If both are missing or `null`, return 400. If either field is invalid, change nothing. A valid change that matches the current values returns 200.
- **PATCH on an unknown id with an invalid body:** return 400, because validation runs first.
- **JSON types are strict:** `{"title": 123}` and `{"completed": "true"}` return 400. Unknown fields are ignored.

**Errors** use `application/problem+json` with `status`, `title` and `detail`. Clients must tolerate extra fields, such as `type` or `instance`.

```json
{"status": 400, "title": "Bad Request", "detail": "Title is required."}
```

| Case | Status | `detail` |
|---|---|---|
| Title missing or blank | 400 | `Title is required.` |
| Title too long | 400 | `Title must be at most 120 characters.` |
| PATCH with nothing to change | 400 | `Provide a title or completed value.` |
| Malformed JSON, empty body or wrong type | 400 | `Failed to read request` (Spring default) |
| Non-numeric id | 400 | Spring default |
| Unknown task | 404 | `Task not found.` |
| Wrong path, method or content type | 404, 405, 415 | Spring default |
| Anything unexpected | 500 | `Unexpected error.` (log the exception, never return it) |

One exception to the format: a disallowed browser origin gets Spring's plain-text 403.

**CORS** on `/api/**`: configurable origins, by default `http://127.0.0.1:3000` and `http://localhost:3000`; methods GET, POST, PATCH, DELETE; no credentials.

## 3. Back-end

```sql
CREATE TABLE IF NOT EXISTS task (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  title VARCHAR(240) NOT NULL,
  completed BOOLEAN DEFAULT FALSE NOT NULL
);
```

H2 counts UTF-16 units, so 120 emoji need 240 (verified). There is no timestamp: `id` already gives creation order.

`application.properties`, added to the existing name:

```properties
server.address=127.0.0.1
server.port=8080
spring.datasource.url=jdbc:h2:file:./data/todo;WRITE_DELAY=0
spring.datasource.username=sa
spring.datasource.password=
spring.sql.init.mode=always
spring.jackson.mapper.allow-coercion-of-scalars=false
management.endpoints.web.exposure.include=health
app.cors.allowed-origins=http://127.0.0.1:3000,http://localhost:3000
```

The database path is relative, so always start from `back-end/`. Add `/data/` to `back-end/.gitignore`.

Package `com.example.backend.task`:

- `Task`: record `(long id, String title, boolean completed)`.
- `TaskRequest`: record `(String title, Boolean completed)`, used by POST and PATCH.
- `TaskTitle`: static `normalize(String)`; trims, validates and returns the title or throws `InvalidTaskException`.
- `TaskRepository`: the SQL. PATCH is one statement, `SET title = COALESCE(:title, title), completed = COALESCE(:completed, completed)`, which gives per-field last-save-wins. Zero rows affected means not found.
- `TaskController`: endpoints and request rules. No service layer, since it would only forward calls.
- `InvalidTaskException` and `TaskNotFoundException`.

Package `com.example.backend.config`:

- `ApiExceptionHandler`: `@RestControllerAdvice` extending `ResponseEntityExceptionHandler`, which already produces the Spring defaults above.
- `WebConfig`: CORS, with origins from `@Value("${app.cors.allowed-origins}") String[]`. Never hard-code them.
- `JacksonConfig`: the property above does **not** stop `123` becoming `"123"`. Add a `JsonMapperBuilderCustomizer` bean (`org.springframework.boot.jackson.autoconfigure`) that calls `withCoercionConfig(LogicalType.Textual, ...)` and sets `Integer`, `Float` and `Boolean` input to `CoercionAction.Fail` (verified).

**Trimming must match JavaScript `trim()`.** Java's `strip()` differs, for example on non-breaking spaces. Remove from both ends every character `c` where `Character.isSpaceChar(c) || (c >= 9 && c <= 13) || c == 0xFEFF`; this is the same set as JavaScript's (verified). Use a loop, because a trailing-whitespace regex can be very slow on hostile input. Count with `codePointCount`.

## 4. Front-end

| File in `src/` | Responsibility |
|---|---|
| `api/tasks.js` | `listTasks()`, `createTask(title)`, `updateTask(id, changes)`, `deleteTask(id)`. Returns parsed JSON (nothing for 204). On a non-2xx response, throws an `Error` with `status` and `detail`; on a network failure, `status` is undefined. Base URL: `process.env.REACT_APP_API_URL \|\| 'http://127.0.0.1:8080'`. |
| `taskTitle.js` | `validateTitle(raw)` returns `{ title, error }`. Uses `raw.trim()` and `[...title].length`, never `.length` on the string. |
| `hooks/useTasks.js` | Holds `tasks`, `loadStatus` (`loading`, `error`, `ready`) and `reload`, `add`, `update`, `remove`. Changes state only after the server replies. On a 404 it removes the task. It rethrows errors so the component can keep its text. |
| `App.js` | Page layout, load states, the `filter` state, the visible list and count derived from `tasks`, focus after a row leaves, and a page-level `role="alert"` message for toggle, delete and 404 errors. |
| `components/TaskForm.js` | Add field. |
| `components/TaskFilter.js` | The three filter buttons and the count. |
| `components/TaskList.js` | Visible rows and the two kinds of empty message. |
| `components/TaskItem.js` | View, edit and confirm-delete modes for one row. |

**Filter and count (US-6)**

- `App` holds `filter` (`all`, `active` or `completed`) in `useState('all')`. Do not store it in the URL or browser storage, so a reload resets it (AC6.4). Compute the visible list and count during render; do not keep them in state.
- Render All, Active and Completed as `<button type="button" aria-pressed={selected}>` inside a `role="group"` labelled "Filter tasks". Show the selected one by more than colour, such as a filled background and bold text.
- Count the active tasks in the full `tasks` array, never in the visible list. Render it only when `loadStatus` is `ready`: "0 tasks left", "1 task left", "2 tasks left". An empty list shows "0 tasks left". Put it in a `role="status"` element so changes are announced.
- After a **successful** add under Completed, set the filter to All (AC6.5). A failed add, or an add under All or Active, leaves it alone. Use the filter selected when the reply arrives.
- Changing the filter discards an unsaved edit in a row that it hides.

**Loading and empty messages**

- While loading, show "Loading tasks..." in a `role="status"` element, and no list, filter, count or empty message. Keep that element mounted and change only its text, because some screen readers miss a live region added with its text. Hide the add form until `ready`, so a late list reply cannot overwrite a new task.
- If loading fails, show a `role="alert"` message and a "Try again" button. Retrying returns to the loading state. When it succeeds, focus the add field, since the button has disappeared.
- No tasks at all, under any filter: "No tasks yet. Add your first one above."
- Tasks exist but none match: "No active tasks. Everything is done!" or "No completed tasks yet."

Behaviour:

- Add new tasks at the start of the array; replace updated ones in place.
- Block repeat submission with a `useRef` flag: state alone updates too late for a double click. The Add button may also be disabled. Keep the text field enabled so it retains focus.
- Do not set `maxLength`, which would silently cut pasted text.
- Show field errors beside the field, linked with `aria-describedby` and `aria-invalid`, in a `role="alert"` element.
- Write user-facing messages in the front-end; do not display the API's `detail`. A 404 says "This task no longer exists, so it was removed from the list."
- Confirm deletion inside the row, not with `window.confirm`: focus moves to Cancel, and Escape cancels. Use a native checkbox for completion.
- Focus within a row: edit opens in the input. Save or cancel returns to that row's Edit button; cancelling a delete returns to its Delete button. A toggle that leaves the row visible keeps focus on its checkbox.
- Focus when a row leaves the view (deleted, 404, or filtered out by a toggle, AC6.3): use the **visible** list from just before the change. Go to the next visible row, else the previous one, else the add field. Focus that row's checkbox after a toggle, otherwise its Edit button. Do this after React renders, and only if focus was in the departed row or was lost to `body`: never take it from a user who has moved on while waiting.
- To keep focus during a request, block repeats with the ref and `aria-disabled` on row controls, not `disabled`, which drops focus.
- Accessible names include the current title: "Edit Buy milk", "Delete Buy milk", and the title itself for the checkbox. In edit mode: "Title of Buy milk", "Save Buy milk", "Cancel editing Buy milk". In confirm mode: "Confirm delete Buy milk", "Cancel deleting Buy milk". Use `aria-label` with a visible word it contains, such as "Delete".
- At phone width (up to 600 px), every control is at least 44 x 44 px, including filters, Save, Cancel and "Try again". For the checkbox, a wrapping `<label>` of that size counts as the target. Rows and filters wrap rather than scroll. Keep a visible `:focus-visible` outline.
- Render titles as ordinary JSX text with `white-space: pre-wrap; overflow-wrap: anywhere`.

Commit `front-end/.env` containing `HOST=127.0.0.1`. Do not add a `proxy` field. Remove unused template files (`logo.svg`, sample styles) and set the page title and `lang`.

## 5. Running and configuring it

Needs JDK 25 and Node 26. Use two PowerShell windows, both starting in the repository root.

**Default ports (8080 and 3000)**

```powershell
# Window 1
cd back-end
.\mvnw.cmd spring-boot:run

# Window 2
cd front-end
npm ci
npm start      # then open http://127.0.0.1:3000
```

**QA ports (8090 and 3090), with a separate database**

```powershell
# Window 1
cd back-end
$env:SERVER_PORT = '8090'
$env:APP_CORS_ALLOWED_ORIGINS = 'http://127.0.0.1:3090,http://localhost:3090'
$env:SPRING_DATASOURCE_URL = 'jdbc:h2:file:./data/qa;WRITE_DELAY=0'
.\mvnw.cmd spring-boot:run

# Window 2
cd front-end
npm ci
$env:PORT = '3090'
$env:REACT_APP_API_URL = 'http://127.0.0.1:8090'
npm start      # then open http://127.0.0.1:3090
```

This way of overriding ports, origin, database and API URL was verified from PowerShell on other free ports. Points to know:

- Spring Boot maps these variables to the properties in section 3; no extra code is needed. They last until the window is closed.
- The front-end port must match an allowed origin. Otherwise every request fails in the browser, and the page shows its load error.
- `REACT_APP_API_URL` is read when `npm start` or `npm run build` runs. Restart after changing it, and do not end it with a slash.
- The database path is relative to `back-end/`, and only one back-end can open a database file at a time. To reset the data, stop the back-end and delete `back-end/data/`.
- If a port is busy, choose another. Do not stop the process using it: it may belong to another squad.

The back-end developer writes these steps in a root `README.md`; the front-end developer replaces the CRA text in `front-end/README.md`.

## 6. Tests

**Back-end (`mvnw test`)**

- Unit tests for `TaskTitle`: 0, 1, 120 and 121 characters, 120 and 121 emoji, non-breaking space, inner spaces.
- API tests with `@SpringBootTest`, `@AutoConfigureMockMvc` (now in `org.springframework.boot.webmvc.test.autoconfigure`) and `@ActiveProfiles("test")`. Cover every row of both contract tables that can be triggered, ordering, partial PATCH, and CORS for an allowed and a disallowed origin.
- `src/test/resources/application-test.properties` sets `spring.datasource.url=jdbc:h2:mem:todo;DB_CLOSE_DELAY=-1`. Add the profile to the existing `BackEndApplicationTests` too, or it opens the real database. Clear the table before each test.

**Front-end (`npm test`; set `CI=true` for a single run)**

- Test `App` through the UI with `jest.mock('./api/tasks')`: load (with its `role="status"` text), empty, error and retry, add, double submit, edit, cancel, toggle, delete, 404, and text kept after a failure. Test `taskTitle.js` directly with the same boundaries as the back-end.
- Filter tests: each filter's rows and `aria-pressed`; All selected on a fresh render; both kinds of empty message; the count for 0, 1 and 2, unaffected by the filter, absent while loading or after a load error, and correct after add, toggle and delete.
- Also: a toggle under Active and under Completed removes the row (AC6.3); a successful add under Completed switches to All, a failed one does not, and an add under Active keeps the filter (AC6.5).
- Focus tests: after a delete, a 404 and a filtering toggle, focus goes to the next visible row, the previous one, or the add field. Find controls by role and accessible name, which also tests the names.
- Test `api/tasks.js` with a fake `global.fetch`, which jsdom lacks.
- CRA sets `resetMocks: true`, so define mock results in `beforeEach`, not in the `jest.mock` factory.
- user-event is version 13: calls are synchronous, there is no `setup()`, and keys are written `{enter}` and `{esc}`.

**QA on the real app (section 5, QA ports)**

- Reload and back-end restart, 200 tasks, and the CORS connection, which mocks cannot prove.
- Every filter with add, edit, toggle and delete: rows, count, empty messages, focus, and reset to All on reload.
- Two tabs: rename in one and complete in the other, and both changes survive; act on a task deleted in the other tab.
- Keyboard only, Lighthouse or axe scan, 320 px touch emulation, and measured 44 x 44 px controls.
- A quick pass of the main flow in Firefox, after the full pass in Chrome or Edge.

## 7. Security

- There is no login, so the loopback binding is the access control. Ports and origins may be overridden, but do not change `server.address` or `HOST` without a new decision on access.
- Other websites cannot write to the API: JSON, PATCH and DELETE need a CORS preflight, and form or `text/plain` posts get 415 (verified).
- Remaining risk: DNS rebinding could let a malicious page pose as a local origin. Accepted for a local todo list; revisit if the data becomes sensitive. Never set the allowed origins to `*`.
- Actuator exposes only `health`, without details. The H2 console is a separate module in Boot 4; do not add it. The database has no password and relies on the user's file permissions.
- Titles are bound as SQL parameters and escaped by React. Never use `dangerouslySetInnerHTML`.
