# Pill Due Notifications

## Goal

Show one system notification for a pill as soon as its next dose is due. “Zero minutes elapsed beyond the due date” means the notification becomes eligible at the due timestamp itself: `now >= dueAt`.

## Proposed first version

The first version will notify while the Pill Tracker page or installed PWA is open. It will use the browser Notifications API through the app's service worker. The user must turn notifications on from a clearly labeled control and grant browser permission. Permission will only be requested after that user action; the app will not ask on page load. Browser notification APIs require a secure context, which the planned GitHub Pages HTTPS site provides. [The Notifications API requires permission](https://developer.mozilla.org/en-US/docs/Web/API/Notifications_API), and permission requests should follow a user gesture. [Permission request guidance](https://developer.mozilla.org/en-US/docs/Web/API/Notification/requestPermission_static)

This first version cannot promise alerts when the browser has fully stopped the app or the device is offline. A page timer cannot wake a closed app, and the existing app has no server to send Web Push messages. Reliable closed-app reminders would need a push service and server-side scheduling, which would change the current single-device, no-backend design.

## Behavior and timing

1. Add a notification setting with states for unsupported, permission not requested, enabled, blocked, and unavailable.
2. Ask for notification permission only after the user selects **Enable notifications**. If permission is denied, explain that it can be changed in browser settings and continue showing due states on the home page.
3. For each pill with at least one dose, calculate `dueAt` as the timestamp of its newest dose plus its configured interval in hours.
4. Do not notify a pill before `dueAt`. When `Date.now() >= dueAt`, display the notification immediately if notifications are enabled and permission is granted.
5. Store the last notified due timestamp for each pill in IndexedDB. Notify only once for a given `dueAt`, preventing repeat alerts after reloads, tab focus changes, or timer rescheduling.
6. When a dose is recorded or edited, or a pill interval changes, recalculate `dueAt`. A new due timestamp is a new reminder event. If the new due timestamp is already in the past, notify once on the next scheduler check.
7. When a dose record is removed, recalculate from the newest remaining dose. If no dose remains, there is no due time and no reminder.
8. Schedule a timer for the nearest future due timestamp while the page is open. Recheck all pills on page load, after data changes, when the page becomes visible, and when the device resumes the page. Timers can be delayed by browser power-saving behavior, so check against the actual timestamp whenever the scheduler runs.
9. Create notifications with `ServiceWorkerRegistration.showNotification()` so they can appear as system notifications on supported desktop and mobile browsers. [Persistent notifications are created by a service worker](https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerRegistration/showNotification).
10. A notification should say which pill is due and provide an **Open tracker** action. Clicking it should focus or open the app's home page. Do not mark a dose as taken from the notification; the user must record that separately.
11. When notifications are disabled or unavailable, keep the existing green, yellow, and red due-state display as the in-app reminder.

## Data changes

- Add an optional `lastNotifiedDueAt` timestamp to each pill record. It is the due timestamp for which a reminder was last shown.
- Keep notification permission in the browser; do not store or ask for names, accounts, or contact details.
- Treat a changed due timestamp as a new event even if the previous due timestamp was already notified.

## Main implementation pieces

- **Home page:** Add the enable/disable control, permission explanation, and current notification state.
- **Dose scheduler module:** Load pills and doses, compute due times, deduplicate reminders, set the next timer, and recheck after visibility or data changes.
- **IndexedDB layer:** Persist and update `lastNotifiedDueAt` without overwriting other pill fields.
- **Service worker:** Add notification click handling that opens or focuses the tracker. Use a relative URL so it works on GitHub Pages project paths.
- **Fallback UI:** If notifications are unsupported, denied, or blocked, show a clear status and retain the on-page due indicators.

## Review checks

- A dose due in the future produces no notification early and one notification when its due time arrives while the app is open.
- A due pill produces only one notification for the same due timestamp, including after reload and tab visibility changes.
- Recording, editing, or removing doses and changing an interval recomputes the next reminder from the newest remaining dose.
- A pill with no dose has no timer or notification.
- Denied permission, unsupported APIs, and service-worker errors show a usable in-app fallback.
- Clicking **Open tracker** returns to the correct GitHub Pages app path.
- Confirm that reminders are not promised while the app is closed; if that becomes required, plan a separate Web Push backend before implementation.
