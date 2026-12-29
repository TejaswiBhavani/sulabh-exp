# Sulabh

Report a public problem, such as garbage, a broken road or a street light, and follow it until it is fixed. In English, Hindi, Bengali, Marathi, Tamil, Telugu and Kannada.

![Home page with a road, a milestone and a form to track a complaint](docs/home.png)

You can try every role without an account. The demo gives you your own copy with invented people and complaints.

- **Citizens** report a problem by typing or speaking, add photos and their location, and accept the work or send it back
- **Officers** see their department's complaints, the most urgent deadline first, and say what they did
- **Administrators** get every complaint that missed its deadline, and decide who is an officer
- **NGOs** start campaigns that people can join
- Anyone can track a complaint by its number, without seeing who reported it
- Everyone can suggest improvements, support them and discuss them

![A solved complaint, shown as milestones along a road](docs/complaint.png)

This is a student project. It is not a government website and does not forward complaints to any authority.

## Run it

You need Java 21, Maven and Node.js 20 or newer.

```
cd frontend
npm ci
npm run build
cd ..
mvn spring-boot:run
```

Open http://localhost:8080. Everything is saved in `data/`.

With Docker instead:

```
docker build -t sulabh .
docker run -p 8080:8080 -v sulabh:/app/data sulabh
```

| Setting | |
|---|---|
| `DATABASE_URL` | Address of a PostgreSQL database. Use one online, because many hosts empty their disk at every restart. |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Creates the first administrator, who can then make other people officers. |

## Good to know

- Deadlines depend on urgency: 2, 5, 10 or 20 days. A missed one goes to the administrators.
- There is no email or SMS. News appears under the bell, and a forgotten password is reset with the recovery code from sign-up.
- Photos are made smaller in the browser, which also removes the hidden location inside them.
- Speech input uses the browser's own service, which may send the sound to its maker. Firefox does not have it.
- The translations have not been checked by native speakers yet. Corrections are welcome in `frontend/src/locales`.

## Tests

`mvn test` uses the running app over HTTP. Set `TEST_DATABASE_URL` to run the same tests on PostgreSQL. GitHub does both for every change, and also builds and starts the Docker image.

Built with Java, Spring Boot, PostgreSQL, React and TypeScript.
