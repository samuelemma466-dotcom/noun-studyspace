# StudySpace

A mobile-friendly, low-data prototype for a NOUN-wide student study companion. This is an independent concept and is not an official NOUN service.

## Run it

From this directory, start a local static server:

```sh
python3 -m http.server 4173
```

Open `http://localhost:4173` in a browser. The service worker can cache the app shell for later offline opening after the first visit. Course, task and note data in this prototype is stored in the browser's local storage.

## Prototype features

- Add courses from any faculty or programme.
- Track course progress and keep course notes.
- Create and complete study tasks with due dates.
- Use 15, 25 and 45 minute focus sessions.
- Review a progress dashboard and study strategies.
- Preview optional StudySpace Plus features and study circles.
- Responsive navigation and installable web-app manifest.

## Demo limitations

- The course cards and tasks shown at first are sample content, not verified NOUN course information.
- There is no account system, cloud sync, AI tutor, live community, subscription billing or payment integration.
- The Plus and study-circle screens are product previews only.
- Prototype data stays in the current browser profile. Do not enter passwords, matriculation numbers or private student records.
- Before a real launch, course information, learning content, student-support links, pricing, accessibility and data handling need review with NOUN students and authorized university stakeholders.
