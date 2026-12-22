# Pill Tracker Implementation Plan

This plan breaks the implementation into reviewable stages. Each stage should leave the app usable before the next stage adds more behavior.

## Stage 1: Project shell and visual foundation

- Create the home page and separate dosage history page.
- Add shared CSS for the requested palette and Roboto from Google Fonts, with a sans-serif fallback.
- Set the default text size to 1.5rem and establish responsive layouts, semantic headings, labels, and keyboard-visible focus styles.
- Add a small JavaScript entry point for each page and confirm direct navigation between the pages works in Google Chrome.

**Review result:** Both pages load, share the visual style, and can be navigated with a keyboard.

## Stage 2: IndexedDB storage layer

- Define an IndexedDB database with stores for pills and dose records.
- Give each pill and dose a stable ID; associate each dose with its pill ID.
- Store pill name, free-text dosage, and interval in hours. Store the dose date/time as a timestamp.
- Add reusable functions to open the database and create, read, update, and delete records.
- Show a clear message if IndexedDB is unavailable or a database operation fails.

**Review result:** Storage functions can preserve and retrieve pill and dose data after a page reload.

## Stage 3: Add and list pills

- Add an “Add New Pill” button on the home page.
- Open a modal with fields for name, free-text dosage, and hours between doses.
- Validate required fields and ensure the interval is a positive number.
- Save the pill, close the modal, and refresh the home page list.
- Show a helpful empty state when no pills have been added.

**Review result:** A user can add a pill and see it on the home page after reloading.

## Stage 4: Dose recording and due-time display

- Add a record-dose action for each pill.
- Default the dose date/time to the current local date and time while allowing edits before saving.
- Show last dose and next due time using the device's local date and time formatting.
- Calculate the next due time from the latest dose timestamp plus the pill's interval.
- Show no next due time until the first dose is recorded.
- Apply light green to doses not yet due, yellow when less than one hour overdue, and light red when one hour or more overdue.

**Review result:** Adding a dose updates the last-dose and next-due details and the due-state color.

## Stage 5: Pill editing and deletion

- Add an edit flow for name, dosage, and interval.
- Recalculate next due time from the latest dose using the updated interval.
- Add a delete action with a confirmation step.
- On confirmed deletion, remove the pill and all associated dose history.

**Review result:** Pill changes persist, due times use updated intervals, and confirmed deletion removes related data.

## Stage 6: Separate dosage history page

- Link each home-page pill to its history page, opening a separate page.
- Pass the selected pill ID in the page URL and load the matching pill and dose records.
- Show the pill details and doses from newest to oldest, with local date and time formatting.
- Handle missing or invalid pill IDs with a clear message and a way back to the home page.

**Review result:** Each pill link opens the correct history in a separate page.

## Stage 7: History correction and removal

- Allow editing a dose timestamp and removing an individual dose record.
- Refresh the history after each change.
- Recalculate the next due time from the latest remaining dose and the pill's current interval.
- Show the no-dose state if no history entries remain.

**Review result:** Dose history changes persist and the home page's due time reflects the latest remaining dose.

## Stage 8: PWA and GitHub Pages setup

- Add a web app manifest with app name, start page, display mode, theme colors, and install icons.
- Add a service worker that caches the pages, scripts, styles, manifest, icons, and other required local assets.
- Serve cached assets when offline so the app shell and pill tracking features remain usable after one successful online load.
- Keep the Google Fonts import optional at runtime and ensure the sans-serif fallback renders when the font request fails.
- Prepare the app for GitHub Pages, accounting for the repository base path in page links and service worker registration/scope.
- Confirm HTTPS deployment conditions needed for PWA installation.

**Review result:** The deployed GitHub Pages app can be installed in Chrome and core pill tracking works after going offline.

## Stage 9: Final usability pass

- Check all flows in Google Chrome, including empty states, invalid form input, storage errors, offline reload, and dates crossing midnight.
- Confirm the palette, font fallback, and 1.5rem default size are consistently applied.
- Review labels, dialog behavior, keyboard use, and color contrast; adjust where practical.

**Review result:** The complete app supports the specified flows online and offline and communicates errors and due states clearly.

## Implementation boundaries

- Keep pill data local to one device using IndexedDB; do not add data export, backup, syncing, or login.
- Do not add as-needed dose scheduling.
- Do not begin implementation until this plan is reviewed and approved.
