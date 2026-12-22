# Pill Tracker Functional Requirements

## Purpose

A small browser-based application for tracking pills, recording doses, and seeing when the next dose is due. The app stores its data in the browser using IndexedDB.

## Requirements

1. The application shall run as a simple HTML, CSS, and JavaScript application compatible with Google Chrome.
2. The application shall store pill details and dosage records in IndexedDB on the user's device.
3. The home page shall show each pill the user is currently tracking.
4. For each pill, the home page shall show the time it was last taken and the time its next dose is due, formatted using the device's local date and time settings.
5. Each pill on the home page shall include a link to that pill's dosage history.
6. Selecting a pill's history link shall open its dosage history on a separate page.
7. The dosage history page shall identify the selected pill and show its recorded doses from newest to oldest, using local date and time formatting.
8. The home page shall provide an Add New Pill button that opens a modal asking for the pill's name, dosage, and duration in hours between doses.
9. Dosage shall be stored and displayed as free text.
10. The application shall allow recording a dose, using the current local date and time by default while allowing the user to edit it.
11. The application shall calculate the next dose due by adding the configured hours between doses to the latest recorded dose time.
12. The application shall make clear when a pill has no recorded dose or no upcoming dose time. A newly added pill with no recorded dose shall have no calculated next dose until a dose is recorded.
13. The application shall allow updating a pill's name, dosage, and hours between doses. When the interval is updated, the next dose time shall be recalculated using the latest recorded dose and the updated interval.
14. The application shall allow deleting a pill after confirmation. Deleting a pill shall also delete its dosage history.
15. The application shall allow correcting or removing an individual dosage history entry. After an edit or deletion, the next dose time shall be recalculated from the latest remaining historical dose and the pill's configured interval.
16. The application shall show a helpful message when there are no pills to track.
17. The application shall handle unavailable or failed IndexedDB storage with a clear message to the user.
18. The home page shall show not-yet-due pills in light green, doses less than one hour overdue in yellow, and doses one hour or more overdue in light red.
19. The application shall be designed for one device without login, syncing, backup, or data export.
20. The application shall use the palette colors `#DBD3AD`, `#E0607E`, `#D36060`, `#C2714F`, and `#F6C5AF`.
21. The application shall use Roboto from Google Fonts, falling back to a sans-serif font when Roboto cannot be downloaded. The default font size shall be 1.5rem.
22. The application shall be installable and usable as a Progressive Web App (PWA) in Google Chrome, with a web app manifest and service worker.
23. The service worker shall cache the app pages, scripts, styles, manifest, and other required local assets so the app shell and pill tracking features remain available offline after the app has been loaded once online. If the Google Font cannot be downloaded, the app shall use its sans-serif fallback.
24. The application shall be hosted on GitHub Pages and served over HTTPS for secure PWA access.
