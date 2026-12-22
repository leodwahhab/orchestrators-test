# Todo list: front end

One page to add, edit, complete, delete and filter tasks. It is built with React (Create React App) and plain CSS, and keeps no data itself: everything is saved through the API in `../back-end`. The API contract is in [docs/architecture.md](../docs/architecture.md).

## Run it

You need Node 26 and the back end running on `http://127.0.0.1:8080`.

```powershell
npm ci
npm start      # then open http://127.0.0.1:3000
```

The page is served on this computer only, because `.env` sets `HOST=127.0.0.1`.

To use other ports, set these variables before starting:

```powershell
$env:PORT = '3090'
$env:REACT_APP_API_URL = 'http://127.0.0.1:8090'   # no slash at the end
npm start
```

The back end must allow the page's address, or every request fails. See "Running and configuring it" in the architecture document. `REACT_APP_API_URL` is read when the command starts, so restart after changing it.

## Test and build

```powershell
$env:CI = 'true'      # run once instead of watching for changes
npm test
npm run build         # output in build/
```

## Where things are

| Path in `src/` | What it does |
|---|---|
| `App.js` | Page layout, filter, count and page-level messages |
| `components/` | Add form, filter, list and task rows |
| `hooks/useTasks.js` | The task list and every change to it |
| `hooks/useFocusAfterRowLeaves.js` | Moves the focus when a row disappears |
| `api/tasks.js` | Requests to the API |
| `taskTitle.js` | Title rules, the same as in the API |
