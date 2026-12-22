# Todo list

A single-screen todo-list app: add, edit, complete, reopen and delete tasks. It has a React front end (`front-end/`) and a Spring Boot API (`back-end/`) that stores the tasks on disk.

**Local use only.** The app has no login, so both servers listen on `127.0.0.1` and other devices cannot open it. Do not expose it to a network.

## Prerequisites

- Java 25 (JDK), with `JAVA_HOME` pointing to it or `java` on the `PATH`
- Node.js with npm (checked with Node 26)

Maven is not needed: the wrapper in `back-end/` downloads it on first use. The database is embedded, so there is nothing else to install.

## Run

Use two terminals, both starting at the repository root. Press Ctrl+C in each to stop.

**1. Back end** (http://127.0.0.1:8080). Always start it from `back-end/`, because the database path is relative to the current folder.

Windows (PowerShell):

```powershell
cd back-end
.\mvnw.cmd spring-boot:run
```

macOS/Linux:

```bash
cd back-end
./mvnw spring-boot:run
```

**2. Front end** (same commands on every system):

```bash
cd front-end
npm install
npm start
```

Then open http://127.0.0.1:3000.

## Test

Back end, from `back-end/`. The tests use an in-memory database and do not touch your tasks.

- Windows: `.\mvnw.cmd test`
- macOS/Linux: `./mvnw test`

Front end, from `front-end/`: `npm test -- --watchAll=false`

## Where the data is stored

Tasks are saved in `back-end/data/`, which Git ignores. The file grows a little with each change (about 15 KB with 200 tasks) and does not shrink, because old space is not reused: reusing it could lose recent tasks if the process is killed. To start over, stop the back end and delete that folder; this deletes all tasks. Only one back end can use the folder at a time; a second one fails to start.

## Use another back-end port

If port 8080 is taken, set `SERVER_PORT` for the back end and point the front end to it with `API_TARGET`. This example uses port 8081.

Windows (PowerShell):

```powershell
# back-end terminal
$env:SERVER_PORT = "8081"
.\mvnw.cmd spring-boot:run

# front-end terminal
$env:API_TARGET = "http://127.0.0.1:8081"
npm start
```

macOS/Linux:

```bash
# back-end terminal
SERVER_PORT=8081 ./mvnw spring-boot:run

# front-end terminal
API_TARGET=http://127.0.0.1:8081 npm start
```

## Documentation

- [Requirements](docs/requirements.md)
- [System design and API contract](docs/system-design.md)
- [Squad tasks](docs/tasks.md)
