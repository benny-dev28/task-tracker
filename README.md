# Task tracker

A clean, simple task tracker that runs in the browser. No sign-up, no server, no build step.

**Live site:** <https://benny-dev28.github.io/task-tracker/>

- Tasks with a deadline, time, priority, list, notes and repeat
- Views for today, upcoming, overdue and completed, plus a seven-day strip
- Alarms with sound, pop-up notifications and snooze
- One tap to add a task to Google Calendar
- Collapsible sidebar, light and dark mode
- Works on phones and computers, can be installed, and opens offline

## Where tasks are saved

Tasks stay in the visitor's own browser (`localStorage`). They are not sent anywhere and do not sync between devices. Clearing site data removes them, and Safari can clear them after about seven days without a visit unless the site is added to the Home Screen. **Download backup** saves a copy and **Restore backup** brings it back.

## Alarms

Alarms ring while the page is open, including in a background tab once notifications are allowed. A site without a server cannot ring when it is closed, so tasks can be added to Google Calendar, which then sends its own reminders. **Add to Google Calendar** opens Google with the task filled in; nothing is sent until it is pressed.

## Run it on your computer

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000>.

## Put it online with GitHub Pages

In the repository, open **Settings → Pages**, choose **Deploy from a branch**, then `main` and `/ (root)`, and save.

## Files

| File | What it does |
| --- | --- |
| `index.html` | The page |
| `css/style.css` | Layout and colours, including dark mode |
| `js/app.js` | The app |
| `js/alarms.js` | Alarm sound, notifications and Google Calendar links |
| `js/store.js` | Saves tasks in the browser |
| `js/theme.js` | Applies light or dark mode before the page draws |
| `sw.js`, `manifest.webmanifest` | Offline use and installing |

The Poppins font is included under the SIL Open Font License (`fonts/LICENSE.txt`).
