# Sulabh

Report a public problem, such as garbage, a broken road or a street light, and follow it until it is fixed. In English, Hindi, Bengali, Marathi, Tamil, Telugu and Kannada.

![Home page of SULABH](docs/home.png)

**Live site: https://sulabh-043l.onrender.com** (after a quiet time, the first visit can take about a minute)

You can try every role without an account. The demo gives you your own copy with invented people and complaints.

- **Citizens** report a problem by typing or speaking, add files, and see every step. When it is marked as resolved, they rate the work or send it back
- **Authorities** see the complaints of their department, add updates with files, and pass on what belongs to another department
- **Administrators** see everything, get each complaint that missed its deadline, and manage people and their roles
- **NGOs** run campaigns with pictures, members and a discussion
- Anyone can track a complaint by its ID, without seeing who reported it
- Everyone can suggest improvements, support them and comment on them

![A complaint with its status timeline](docs/complaint.png)

Reports show trends, categories, departments, delays, satisfaction and a simple forecast. Each one can be saved as PDF, Excel or CSV.

![Reports with charts](docs/reports.png)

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
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Creates the first administrator, who can then give other people their roles. |
| `BREVO_API_KEY`, `MAIL_FROM` | Optional. Sends emails through [Brevo](https://www.brevo.com) from an address you confirmed there. |
| `SITE_URL` | Address of the site for links in emails. Render sets it by itself. |

## Good to know

- Deadlines depend on urgency: 2, 5, 10 or 20 days. A missed one goes to the administrators.
- News appears under the bell, and by email if it is set up. Without email, a forgotten password is reset with the recovery code from sign-up.
- Photos are made smaller in the browser, which also removes the hidden location inside them.
- Speech input uses the browser's own service, which may send the sound to its maker. Firefox does not have it.
- The translations have not been checked by native speakers yet. `npm run lint` finds missing ones. Corrections are welcome in `frontend/src/locales`.

## Tests

`mvn test` uses the running app over HTTP. Set `TEST_DATABASE_URL` to run the same tests on PostgreSQL. GitHub does both for every change, and also builds and starts the Docker image.

Built with Java, Spring Boot, PostgreSQL, React and TypeScript.
