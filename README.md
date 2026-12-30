# Task tracker

A clean, simple task tracker that runs in the browser. Use it straight away, or create an account to see the same tasks on every device. No build step.

**Live site:** <https://benny-dev28.github.io/task-tracker/>

- Tasks with a deadline, time, priority, list, notes and repeat
- Views for today, upcoming, overdue and completed, plus a seven-day strip
- Alarms with sound, pop-up notifications and snooze
- One tap to add a task to Google Calendar
- Collapsible sidebar, light and dark mode
- Works on phones and computers, can be installed, and opens offline

## Where tasks are saved

**Without an account**, tasks stay in the visitor's own browser (`localStorage`) and do not sync. Clearing site data removes them, and Safari can clear them after about seven days without a visit unless the site is added to the Home Screen.

**With an account**, tasks are saved in a Supabase database and appear on every device the person logs in on. A copy stays on the device, and changes made offline are sent when the connection returns. Row level security in `supabase/schema.sql` limits each person to their own tasks. Logging out removes the copy from that device, and an account can be deleted from the account window.

**Download backup** saves a copy either way, and **Restore backup** brings it back.

## Security

- The database only lets a signed-in person reach their own tasks (row level security).
- A strict content security policy allows only the site's own scripts, styles and fonts, and the database address.
- New passwords need at least 10 characters and are checked against known leaks. Only the first five characters of the password's fingerprint are sent to haveibeenpwned.com.
- Changing the password or deleting the account asks for the current password. A password change logs out other devices.
- Logins are never accepted from a link, and the page refuses to run inside other sites.
- The key in `js/config.js` is a publishable one and is safe to be public. Never add a `service_role` or secret key to this repository.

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
| `js/store.js` | Saves tasks in the browser or the account |
| `js/account.js` | Sign up, log in and the account window |
| `js/config.js` | Address and public key of the database |
| `supabase/schema.sql` | Database tables and privacy rules |
| `vendor/` | Supabase browser library (MIT) |
| `js/theme.js` | Applies light or dark mode before the page draws |
| `sw.js`, `manifest.webmanifest` | Offline use and installing |

The Poppins font is included under the SIL Open Font License (`fonts/LICENSE.txt`).
