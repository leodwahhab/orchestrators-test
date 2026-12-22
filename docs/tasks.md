# Squad tasks

Criteria (US, R) are in [requirements.md](requirements.md); sections (§) are in [system-design.md](system-design.md). Those documents are the source of truth. If something is missing or contradictory, ask the tech lead (design) or the PM (behaviour) before coding around it.

**Flow:** TASK-1 and TASK-2 run in parallel, each on its own feature branch with a PR into `t3-branch`. TASK-3 reviews each PR as it opens. TASK-4 starts after both PRs are merged.

| Task | Owner | Depends on |
|---|---|---|
| TASK-1 Back end | Java developer | Nothing |
| TASK-2 Front end | React developer | Nothing: build against the contract in §4 |
| TASK-3 Code review | Code reviewer | Each PR, separately |
| TASK-4 QA | QA | TASK-1 and TASK-2 merged |

## TASK-1 Back end: tasks API

**Goal:** a working API that stores tasks on disk and enforces the title rules itself.

**Scope**
- Everything under `back-end/`: dependencies, table, endpoints, validation, errors, configuration, `.gitignore` entry and tests.
- Root `README.md`: what the app is, prerequisites, how to run and test both sides (Windows and macOS/Linux commands), where the data is stored, how to change the back-end port, and that the app is local only.
- Not included: anything under `front-end/`.

**Criteria:** US-8, R1 to R4, and the API side of US-1.1, US-1.5, US-2.5, US-3.1, US-4.3 and US-5.1.
**Design:** §2, §3 (back end), §4, §5, §7 (back end).

**Definition of done**
- [ ] Every row of the §4 tables is implemented and covered by a test, except the accepted Tomcat case.
- [ ] `.\mvnw.cmd test` passes and neither creates nor changes `back-end/data/`.
- [ ] Checked on the running app: a task survives a normal restart and a killed process, and the server listens on 127.0.0.1 only.
- [ ] README commands for the back end were run as written; those for the front end match §5.
- [ ] PR into `t3-branch` lists the criteria covered; review is approved and it is merged.

## TASK-2 Front end: todo-list screen

**Goal:** a simple, friendly screen for managing tasks, clear when something fails and usable at phone size and by keyboard.

**Scope**
- Everything under `front-end/`: the screen, API client, styling, `.env`, dev proxy, tests, and removal of the demo content.
- Delete `front-end/README.md` (generic Create React App text); the root README from TASK-1 replaces it.
- Not included: anything under `back-end/`, UI libraries, or features listed as out of scope.

**Criteria:** US-1 to US-7, R1 to R4.
**Design:** §2, §3 (front end), §4 (including front-end handling), §5 (front-end configuration), §6, §7 (front end).

**Definition of done**
- [ ] All linked criteria work against the §4 contract. If TASK-1 is not merged yet, use mocked responses and say so in the PR.
- [ ] `npm test -- --watchAll=false` and `npm run build` pass, with no new lint warnings.
- [ ] Checked in a browser at 320 px and desktop width, and by keyboard alone.
- [ ] The dev server listens on 127.0.0.1 only.
- [ ] PR into `t3-branch` includes screenshots at both widths and lists the criteria covered; review is approved and it is merged.

## TASK-3 Code review

**Goal:** only correct, simple code that follows the agreed design reaches `t3-branch`.

**Scope**
- Review both PRs for correctness, agreement with the §4 contract, scope, readability, security and useful tests.
- Run the PR's tests rather than relying on its description.
- Mark each comment as blocking or optional. The PR's author makes the fixes; the reviewer re-checks them.

**Criteria:** those linked in the PR's task.
**Design:** all; for the second PR, also check that both sides agree on §4.

**Definition of done**
- [ ] Each PR has a recorded verdict, and no blocking comment is open at approval.
- [ ] Nothing out of scope was added, and any change to the contract was made in §4 first.
- [ ] Fix PRs from TASK-4 are reviewed the same way.

## TASK-4 QA

**Goal:** evidence that the integrated app meets every acceptance criterion.

**Scope**
- Test `t3-branch` with both sides running, following only the root README to start it.
- Check every criterion, plus the QA list in §7 and the agreed decisions Q1 to Q5.
- Call the API directly for US-8, including title limits and invalid requests.
- Report defects with steps, expected and actual results, the criterion, and severity. Developers fix them by PR; QA retests.

**Criteria:** all, US-1 to US-8 and R1 to R4.
**Design:** §4 to §8.

**Definition of done**
- [ ] Every criterion is marked pass or fail with evidence, and both automated test suites pass on `t3-branch`.
- [ ] No failed criterion remains, unless the PM accepts it in writing.
- [ ] The PM receives a short report: results, open defects and known limitations.
