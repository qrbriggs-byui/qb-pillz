# Pill Due Notification Implementation Plan

This plan adds opt-in system reminders when a pill becomes due. It builds on the existing IndexedDB database and service worker. It does not add a server or promise notifications while the app is closed.

## Stage 1: Notification state and due-time rules

- Define `lastNotifiedDueAt` as an optional timestamp on a pill record.
- Add an IndexedDB update method that changes this field without replacing other pill data.
- Use one shared due-time calculation: newest dose timestamp plus interval hours in milliseconds.
- Treat `now >= dueAt` as due. A pill with no doses has no due time.
- Define a notification event by the combination of pill ID and due timestamp so a changed schedule can produce a new reminder.

**Review result:** The due timestamp and notification identity are clear and can be calculated consistently from existing data.

## Stage 2: Notification permission and settings UI

- Add an **Enable notifications** control on the home page.
- Explain that notifications are system alerts and that reminders are only reliable while the app is open in this version.
- Check whether notifications and service workers are supported before enabling the control.
- Request permission only from the control's click handler.
- Show enabled, permission-needed, blocked, unsupported, and setup-error states.
- If permission is denied or unavailable, keep the existing on-page due colors and show a helpful message.
- Add a way to disable reminders in the app without changing the browser's permission setting.

**Review result:** Users can enable or disable reminders and understand permission or support issues without losing the on-page schedule.

## Stage 3: Due scheduler module

- Add a scheduler module that loads pills and doses from IndexedDB and finds the latest dose for each pill.
- If notifications are enabled and permission is granted, immediately check due pills on page load.
- For a future due time, schedule a timeout for the nearest due pill. Recompute the nearest time after every scheduler pass.
- Recheck on page visibility changes, window focus, and device resume because browsers can delay timers in background tabs.
- When a pill is due, show one reminder for its pill ID and exact due timestamp.
- Persist the notification marker only after the notification is successfully submitted to the service worker.
- Prevent duplicate reminders when multiple tabs are open by claiming a due event in a read-write IndexedDB transaction before showing it; clear or avoid a claim if showing the notification fails.
- After processing due pills, schedule the next future due timestamp.

**Review result:** A future dose does not notify early; a due dose notifies once when a page is active, and repeating scheduler checks do not repeat the same reminder.

## Stage 4: Service worker notification behavior

- Use the active service worker registration's `showNotification()` method for system notifications.
- Include the pill name and a short due reminder, with the app icon.
- Add an **Open tracker** action and a notification-click handler in the service worker.
- Resolve the home page URL relative to the service worker registration scope so GitHub Pages repository paths work.
- On click, focus an existing app window if available or open the home page otherwise.
- Keep notification code behind permission and support checks and handle rejected calls as setup/runtime errors.

**Review result:** A notification appears through the system UI and its action returns the user to the tracker at the correct deployed path.

## Stage 5: Connect schedule changes to reminders

- Re-run the scheduler after a dose is added or edited, a dose is deleted, a pill interval is edited, or a pill is deleted.
- Recompute from the latest remaining dose and current interval after each change.
- If a changed due timestamp is already past, notify on the next scheduler pass once for that new timestamp.
- If a pill has no dose or is deleted, clear its timer and do not show a reminder.
- Recheck when the user returns from the separate history page so due calculations use the latest records.

**Review result:** Each schedule change updates the timer and notification behavior from current IndexedDB data.

## Stage 6: Reliability and usability review

- Check due times in the future, exactly due, and already overdue.
- Check repeated reloads, visibility changes, and two open tabs for duplicate reminders.
- Check schedule edits, dose edits/deletions, and removal of the last dose.
- Check permission granted, denied, dismissed, and unsupported states.
- Check service worker unavailable or notification display failure and confirm the on-page status remains useful.
- Check notification action URLs on the GitHub Pages project path.
- Confirm the UI does not promise closed-app or offline delivery. If that becomes necessary, write a separate design for Web Push, a push subscription, and a server-side sender before implementation.

**Review result:** Reminder behavior is understandable, deduplicated, connected to dose changes, and has an in-app fallback.

## Scope boundary

This plan covers notifications while a page or installed PWA is open. It does not add background polling, a push server, account features, or reliable closed-app scheduling.
