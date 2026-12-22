# Todo List: Tasks

Stories and acceptance criteria (AC) are in [requirements.md](requirements.md); design and API contract are in [architecture.md](architecture.md).

**Order:** T1 and T2 run in parallel against the contract in architecture.md section 2. T3 starts when both are done. Neither developer changes the contract alone: raise it with the Tech Lead, who updates architecture.md first. T1 touches only `back-end/` and the root `README.md`; T2 touches only `front-end/`.

## T1. Back end: task API

**Owner:** Java developer. **Depends on:** contract only.

**Scope**
- The five endpoints, request rules, error format and CORS in architecture.md section 2.
- File storage that survives a restart, plus the configuration and structure in section 3.
- Automated tests from section 6, isolated from the real database file.
- Root `README.md` with the steps to run both sides and reset the data.

**Covers (server side)**
- US-1: AC1.1, AC1.3. US-2: AC2.1, AC2.3. US-3: AC3.2 to AC3.4. US-4: AC4.1, AC4.2. US-5: AC5.2.
- All of requirements section 3.
- Not US-6: filtering and counting happen in the UI, so add no filter parameter.

**Definition of done**
- `mvnw test` passes, covering every contract row that can be triggered, both title boundaries (120 and 121, plain and emoji), ordering and partial updates.
- Tasks created through the running API are still there after a restart.
- The server listens only on 127.0.0.1, and the database file is ignored by git.
- The datasource URL contains `WRITE_DELAY=0`, so an acknowledged save survives a hard kill.
- The back-end README steps were followed from a clean state and work.

## T2. Front end: todo page

**Owner:** React developer. **Depends on:** contract only; use a mocked API until T1 is ready.

**Scope**
- One page to add, list, edit, complete, delete with in-row confirmation, and filter, as in architecture.md section 4.
- All/Active/Completed filter and "N tasks left" count, computed from the loaded list.
- Empty, loading and error states; keyboard and focus behaviour; responsive layout; simple, friendly styling.
- Automated tests from section 6, plus the filter and count.
- Remove unused template content and replace the text of `front-end/README.md`.

**Covers**
- US-1 to US-6, all ACs (AC2.3 needs T1 and is verified in T3).
- Title rules in requirements section 3, and all of sections 4 and 5.

**Definition of done**
- `npm test` (with `CI=true`) and `npm run build` pass without warnings from our code.
- Tests cover each story's success path, invalid titles, load failure and retry, failed changes, "not found", double submission, every filter, both empty messages, count wording for 0, 1 and 2, and AC6.3 to AC6.5.
- The page was checked in a browser at 320 px and desktop widths, and by keyboard alone.
- No new packages, and requests follow the contract exactly.

## T3. QA: verify the whole app

**Owner:** QA. **Depends on:** T1 and T2 done and code-reviewed.

**Scope:** test the real front end against the real back end, started from the README. Do not fix code; report defects to the owning developer and retest.

**Checks**
- **Stories:** every AC in US-1 to US-6, in Chrome or Edge, plus a quick pass of the main flow in Firefox.
- **Persistence (AC2.3):** reload the page, then restart the back end.
- **API directly:** validation, "not found" and malformed requests, confirming that rejected requests change nothing and expose no internal details.
- **Titles:** 120 and 121 characters, emoji, only spaces, `<b>hi</b>`, and 120 characters without spaces.
- **Failures (section 4):** stop the back end before loading and before each kind of change; delete a task in a second tab, then act on it in the first.
- **Two tabs (AC3.4, AC4.2):** rename in one and complete in the other; both changes survive.
- **Filter (US-6):** toggle, add, edit and delete under each filter; check the count, empty messages and focus.
- **Accessibility and layout (section 5):** keyboard only, Lighthouse or axe scan, 320 px touch emulation and desktop, control sizes.
- **Volume:** the page stays usable with 200 tasks.

**Definition of done**
- Each AC is reported as pass or fail, with evidence for failures (steps, expected, actual, severity). Anything not tested is listed as such.
- Both automated test suites pass on the final code.
- No failed AC remains open unless the PM accepts it explicitly.
