# Todo-list app: system design

Implements `docs/requirements.md`. Section 4 is the contract between front end and back end: change it here first, not in code. Items marked (V) were verified on 2026-12-22 in a throwaway copy of the skeletons.

## 1. Architecture

```
Browser -> CRA dev server 127.0.0.1:3000 --/api proxy--> Spring Boot 127.0.0.1:8080 -> SQLite file in back-end/data/
```

Two local processes. The browser only talks to port 3000, so there is one origin and no CORS. The back end owns the rules and the data; the front end repeats the title check only for quick feedback.

## 2. Library choices

| Need | Choice | Why | Rejected |
|---|---|---|---|
| Storage | SQLite (`org.xerial:sqlite-jdbc`, runtime scope, no version: Boot manages it) (V) | Embedded, nothing to install, keeps every saved task when killed, small file | H2, our first choice: loses saved tasks or grows without limit (section 5). PostgreSQL in Docker: an install step for one user. JSON file: we would write our own crash safety |
| Data access | `spring-boot-starter-jdbc` with `JdbcClient` (V) | One table, five short SQL statements | JPA, Spring Data JDBC: more concepts than one table needs |
| Schema | `schema.sql` with `CREATE TABLE IF NOT EXISTS` (V) | One table | Flyway: add it when the schema first changes |
| Validation | Hand-written, about 30 lines | `@Size` counts UTF-16 units, and default JSON binding hides missing versus null and wrong types | `spring-boot-starter-validation` |
| Errors | Spring `ProblemDetail` (V) | Built in, standard format | Custom error class |
| HTTP client, state | `fetch`, `useState` | One screen | axios, React Query, Redux |
| Styling | Plain CSS | One screen | UI kits, Tailwind |
| Dev proxy | `src/setupProxy.js` with `http-proxy-middleware` `^2.0.12` as a dev dependency (V) | See section 5 | `proxy` in `package.json` |

Boot 4 facts for the back-end dev (V): Jackson 3 lives in `tools.jackson.*` (annotations stay in `com.fasterxml.jackson.annotation`); `AutoConfigureMockMvc` is in `org.springframework.boot.webmvc.test.autoconfigure`. The two test starters already in the POM are enough.

CRA 5 installs, tests, builds and starts on Node 26 with React 19 (V). Its dev server prints deprecation and "written outside of output.path" warnings; ignore them.

## 3. Structure and data model

Back end, package `com.example.backend.task`:

- `Task`: record `(long id, String title, boolean completed)`; also the response body.
- `TaskController`: the endpoints. Bodies are read as `Map<String, Object>`, which keeps missing, null and wrong type distinguishable.
- `TaskInput`: turns that map into valid values or throws `InvalidTaskException`. All title rules live here.
- `TaskRepository`: the SQL, through `JdbcClient`. Create with `INSERT ... RETURNING id, title, completed`: SQLite returns generated keys as `Integer`, so `getKeyAs(Long.class)` fails (V).
- `ApiExceptionHandler`: `@RestControllerAdvice` extending `ResponseEntityExceptionHandler`. Maps invalid input to 400, unknown task to 404, and anything else to a logged 500.

There is no service class: it would only forward calls.

```sql
CREATE TABLE IF NOT EXISTS task (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,   -- without AUTOINCREMENT, SQLite can reuse a deleted id
  title     TEXT    NOT NULL,                    -- length is checked in TaskInput
  completed BOOLEAN NOT NULL DEFAULT FALSE
);
```

Ids increase but may have gaps. Newest first means `ORDER BY id DESC`, so no timestamp is stored.

Front end, in `src/`:

- `api/tasks.js`: the only file that calls `fetch`. Exports `listTasks()`, `createTask(title)`, `updateTask(id, changes)`, `deleteTask(id)`. On failure throws an `ApiError` with `status` (`0` if there was no response) and `detail`.
- `taskTitle.js`: trims and validates a title.
- `App.js`: holds the tasks and the loading, error and list states.
- `components/`: `AddTaskForm.js`, `TaskList.js`, `TaskItem.js` (view, edit and confirm-delete modes).

Remove the CRA demo content (logo, `App.css` demo styles, sample test) and set the page title in `public/index.html`.

## 4. REST contract

Base path `/api/tasks`, no trailing slash. JSON in UTF-8. A task always has exactly these three fields:

```json
{"id": 7, "title": "Buy milk", "completed": false}
```

| Operation | Request body | Success | Errors |
|---|---|---|---|
| `GET /api/tasks` | none | 200, array of all tasks by `id` descending; `[]` if none | |
| `GET /api/tasks/{id}` | none | 200, task | 400, 404 |
| `POST /api/tasks` | `{"title": "Buy milk"}` | 201, task with `completed: false`, header `Location: /api/tasks/7` | 400, 415 |
| `PATCH /api/tasks/{id}` | `title`, `completed` or both | 200, full updated task | 400, 404, 415 |
| `DELETE /api/tasks/{id}` | none | 204, no body | 400, 404 (also on a repeated delete) |

**Title.** Trim both ends, then require 1 to 120 Unicode code points. Store and return the trimmed title. Both sides must trim the same characters, and Java's `strip()` differs from JavaScript's `trim()`:

- JavaScript: `const t = raw.trim(); const n = [...t].length;`
- Java: remove leading and trailing `[\s\p{Z}\uFEFF]` by regex, then `t.codePointCount(0, t.length())`. This class matches exactly what `trim()` removes (V).

A simple emoji counts as 1; combined ones (families, flags, skin tones) count as several. Interior characters are kept as sent.

**Request bodies**

| Case | `title` | `completed` (PATCH only) |
|---|---|---|
| Missing | POST: 400. PATCH: unchanged | Unchanged |
| `null` | 400 | 400 |
| Wrong type (`123`, `"true"`) | 400, never converted | 400, never converted |
| Empty or too long after trimming | 400 | n/a |

- PATCH with neither `title` nor `completed` is 400.
- Unknown fields are ignored. That includes `id` anywhere and `completed` in a POST: new tasks always start as not completed.
- Any invalid field rejects the whole request and nothing changes.
- PATCH changes only the fields sent, in one SQL `UPDATE`. The last write wins per field, so renaming in one tab does not undo completing in another.
- If the body is invalid and the task is also unknown, the answer is 400.

- POST and PATCH accept only `application/json`; anything else, HTML forms included, is 415.

**Errors.** Content type `application/problem+json`, always with these fields; clients must tolerate extra ones:

```json
{"title": "Bad Request", "status": 400, "detail": "Title must have at most 120 characters."}
```

| Status | When | `detail` |
|---|---|---|
| 400 | Missing, null or non-text title | `Title is required and must be text.` |
| 400 | Empty after trimming | `Title must not be empty.` |
| 400 | Too long | `Title must have at most 120 characters.` |
| 400 | Null or non-boolean `completed` | `Completed must be true or false.` |
| 400 | PATCH without a known field | `Provide title or completed.` |
| 400 | Broken JSON, empty body, body not an object; id not a whole number | Spring's default text |
| 404 | Unknown task | `Task not found.` |
| 404, 405, 415 | Unknown path, method or non-JSON content type | Spring's default text |
| 500 | Anything unexpected (cause is logged only) | `Something went wrong. Please try again.` |

If both fields are invalid, report the title. One exception to the format: Tomcat answers unparseable URLs such as `/api/tasks/%zz` with its own HTML 400 before Spring runs (V). We accept that.

**Front-end handling.** Branch on `status`, never on `detail` text. A 400 may show `detail`. A 404 on PATCH or DELETE says the task no longer exists and removes it from the list. Everything else, including no response, gets a generic "could not save, try again" message. With the back end down, the proxy answers 504 in plain text (V), so do not assume an error body is JSON.

## 5. Configuration

`back-end/src/main/resources/application.properties`:

```properties
spring.application.name=back-end
server.address=127.0.0.1
server.port=8080
spring.datasource.url=jdbc:sqlite:./data/todo.db
spring.datasource.hikari.maximum-pool-size=1
spring.sql.init.mode=always
spring.mvc.problemdetails.enabled=true
management.endpoints.web.exposure.include=health
```

- **Why not H2.** Kill tests, comparing the data after restart with every confirmed change (V):

  | Setup | Database alone: wrong after kill | Real app: wrong after kill | Largest file (database alone, about 6,000 changes) |
  |---|---|---|---|
  | H2, `WRITE_DELAY=0` | 50 of 70 | 8 of 64 | 5.5 MB |
  | H2, also `REUSE_SPACE=FALSE` | 0 of 70 | 0 of 16 | 90 MB, about 15 KB per change |
  | SQLite, default settings | 0 of 70 | 0 of 64 | 40 KB |

- **SQLite settings.** Keep its defaults (`synchronous=FULL`, rollback journal). One pooled connection makes requests take turns, which avoids "database is locked" errors inside the app and keeps the in-memory test database in one piece. 300 simultaneous creates and 300 updates all succeeded (V).
- **Database location:** `back-end/data/todo.db`, relative to the working directory, so always start from `back-end/`. SQLite does not create the folder and the app fails to start without it (V), so commit an empty `data/.gitkeep` and put `/data/*` and `!/data/.gitkeep` in `back-end/.gitignore`. Never delete a `todo.db-journal` file: SQLite may need it to recover.
- **Native access.** Java 25 warns that the driver loads a native library. In `pom.xml`, set `<jvmArguments>--enable-native-access=ALL-UNNAMED</jvmArguments>` in the `spring-boot-maven-plugin` configuration. The warning still appears in tests and is harmless.
- **Actuator:** health only.
- **Test isolation:** put `spring.datasource.url=jdbc:sqlite::memory:` in `src/test/resources/config/application.properties`. It overrides that one property and keeps the rest, and tests never touch `data/` (V). A file at `src/test/resources/application.properties` would replace the main one instead.
- **No CORS configuration.** Other websites cannot read our responses, and their JSON, PATCH and DELETE requests fail the browser's preflight. HTML forms need no preflight, and Spring would also fill a `Map` body from a form and create a task. So POST and PATCH must declare `consumes = MediaType.APPLICATION_JSON_VALUE`; a form then gets 415 (V).

`front-end/.env` (committed): `HOST=127.0.0.1` and `PORT=3000`. `front-end/src/setupProxy.js` (V):

```js
const { createProxyMiddleware } = require('http-proxy-middleware');
module.exports = (app) =>
  app.use(createProxyMiddleware('/api', { target: process.env.API_TARGET || 'http://127.0.0.1:8080' }));
```

By default CRA listens on every network interface, and its proxy would expose the API to the local network. Setting `HOST=127.0.0.1` prevents that, but together with the `proxy` field in `package.json` it stops the dev server from starting (V). Hence `setupProxy.js`.

If 8080 is taken, set `SERVER_PORT` for the back end and `API_TARGET` for the front end.

**Run:** in `back-end/`, `.\mvnw.cmd spring-boot:run`; in `front-end/`, `npm install` then `npm start`; open http://127.0.0.1:3000. **Test:** `.\mvnw.cmd test`; `npm test -- --watchAll=false`.

## 6. Front-end behaviour

- **No optimistic updates.** Change the list only from a successful response, so a failure always leaves the last saved state on screen.
- **Double submission.** Guard with a ref, not only with state, because two events can fire before a re-render. Ignore a second action on a task while one is pending. Avoid `disabled` on the focused control, since it drops focus.
- **While saving,** the add or edit field is `readOnly` and keeps focus, so nothing typed can be lost when the save completes. Escape and Cancel are ignored until it does.
- **Adding before the list has loaded (US-1.6).** The add field and button are `disabled` while the list loads and after a load failure. Nothing in the form has focus then, so `disabled` is safe here.
- **Delete confirmation** is inline in the row ("Delete this task?" with Delete and Cancel), not a modal. Escape also cancels.
- **Focus.**
  - After saving or cancelling an edit: that task's Edit button.
  - Opening the delete confirmation: its Cancel button. Cancelling it: that task's Delete button.
  - After a delete, or a 404 that removes the task: the next task's Delete button, else the previous one's, else the add field. Move focus only if it was inside the removed row, or was lost with it.
  - "Try again": on success, the add field, once it is enabled. On another failure, the "Try again" button.
- **Task no longer exists (404).** Show the message in an alert outside the list, because the row and any message in it disappear. Keep it until the next successful action. Other failures show their message in the row or next to the add field.
- **Accessible names,** using the saved title: checkbox "Completed: Buy milk"; "Edit Buy milk"; "Delete Buy milk"; "Confirm delete Buy milk"; "Cancel deleting Buy milk"; edit field "Title of Buy milk"; "Save Buy milk"; "Cancel editing Buy milk". Visible labels stay short.
- **Layout and accessibility.** Follow US-7: 320 px width, 44 x 44 px targets, visible focus and AA contrast.
- **Too-long titles.** Do not set `maxLength`: it cuts pasted text silently and counts UTF-16 units.
- **Text.** Render titles as normal JSX text, with `overflow-wrap: anywhere`. Announce errors with `role="alert"`.

## 7. Testing

- **Back end:** `@SpringBootTest` with `@AutoConfigureMockMvc` against in-memory SQLite, covering every row of the section 4 tables. Include 120 and 121 emoji, a non-breaking space as the whole title, partial updates, ordering, an unchanged task after a rejected PATCH, and a form POST answered with 415. Clear the table before each test.
- **Front end:** React Testing Library with `global.fetch` mocked, covering each user story's main flow, load failure and retry, failed saves that keep typed text, 404 removal, adding unavailable until loaded, focus moves, double submission, and title rules. `user-event` is v13: calls are synchronous and there is no `setup()`. No MSW: the CRA Jest setup is old and one mocked function is enough.
- **QA, on the running app:** persistence across a normal stop and a killed process (let the app run for over a minute with some changes, then save and kill at once; repeat several times), 320 px layout, keyboard use, an automated accessibility check, 200 tasks, and two tabs.

## 8. Risks

| Risk | Response |
|---|---|
| CRA is unmaintained and `npm install` reports vulnerabilities in it | Accepted for local use; do not run `npm audit fix --force`. Moving to Vite is a separate proposal |
| No login | Both servers listen on loopback only. The dev server does not check the `Host` header in this setup, so a DNS-rebinding site could in theory reach the API; accepted for a local todo list |
| A phone cannot open the app while it is loopback-only | Phone layout is checked by emulation. Real phone access needs a stakeholder decision |
| Two back ends on one database file, on different ports | SQLite allows it and both can write (V). A clash could return a 500, but run only one |
| SQLite uses a native library | The driver bundles it for common Windows, macOS and Linux systems; we tested Windows only |
