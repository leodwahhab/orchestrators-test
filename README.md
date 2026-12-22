# Todo list

A simple todo-list app: a React page (`front-end/`) backed by a Spring Boot CRUD API (`back-end/`) that stores tasks in a local H2 file. Both listen only on `127.0.0.1`.

Scope is in [docs/requirements.md](docs/requirements.md); the design and API contract are in [docs/architecture.md](docs/architecture.md).

## Run it

Needs JDK 25 and Node 26. Use two PowerShell windows, both starting in the repository root.

```powershell
# Window 1: API on http://127.0.0.1:8080
cd back-end
.\mvnw.cmd spring-boot:run

# Window 2: page on http://127.0.0.1:3000
cd front-end
npm ci
npm start
```

Then open http://127.0.0.1:3000. To check the API alone, open http://127.0.0.1:8080/api/tasks or http://127.0.0.1:8080/actuator/health.

Always start the back end from `back-end/`, because the database path is relative to it. Stop either side with Ctrl+C.

## Use other ports or another database

This example uses ports 8090 and 3090 and a separate database.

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
npm start
```

- The variables last until the window is closed.
- The page's origin must be in `APP_CORS_ALLOWED_ORIGINS`; otherwise the browser blocks every request.
- `REACT_APP_API_URL` has no trailing slash and is read at start, so restart after changing it.
- If a port is busy, choose another instead of stopping the process that uses it.

## Data

Tasks are stored in `back-end/data/`, which git ignores, and survive restarts. Only one back end can open a database file at a time.

To delete all tasks, stop the back end, then run this from the repository root:

```powershell
Remove-Item -Recurse back-end\data
```

## Test it

```powershell
# From back-end/ (uses an in-memory database, never the real file)
.\mvnw.cmd test

# From front-end/
$env:CI = 'true'
npm test
```
