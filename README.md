# Todo list

A small todo app: a Spring Boot back end (`back-end/`) and a React front end (`front-end/`).

You need Java 25, Maven and Node.js 24.

## Start the back end

```sh
cd back-end
mvn -B verify
java -jar target/back-end-0.0.1-SNAPSHOT.jar
```

It listens on http://localhost:8080.

## Start the front end

In a second terminal:

```sh
cd front-end
npm ci
npm start
```

Open http://localhost:3000. Requests to `/api` are forwarded to the back end.

## Tests

```sh
cd back-end && mvn verify
cd front-end && CI=true npm test
```

The API has no login. Run it on your own computer only and do not deploy it as it is.
