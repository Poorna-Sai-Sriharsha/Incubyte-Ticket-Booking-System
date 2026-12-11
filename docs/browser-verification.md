# Browser verification

Real Chromium run with Playwright against the running SPA and API on 2026-12-11.
The database was cleared of events and bookings first, so the run creates its own data.

Run it with Playwright installed:

```bash
node scripts/browser-verify.mjs
```

Screenshots are written to `docs/screenshots/`. The auth routes are rate limited to 20 requests
per 15 minutes, so repeated runs in a short window get 429; restart the API before another run.

```text
SHOT  01-sign-in.png
PASS  API rejects a wrong password  [HTTP 401]
PASS  Login page shows the server error
SHOT  02-sign-in-error.png
SHOT  03-register.png
PASS  Registration signs the new user in
PASS  Duplicate registration shows the server message  [An account with this email already exists]
SHOT  04-register-duplicate.png
PASS  Admin can sign in
SHOT  05-admin-add-event.png
PASS  Admin created an event through the form
SHOT  06-admin-events.png
SHOT  07-admin-edit-event.png
PASS  Admin updated an event
SHOT  08-admin-add-seats.png
PASS  Admin added seats
SHOT  09-admin-delete-confirm.png
PASS  Admin deleted an event
PASS  Dashboard shows upcoming events  [2 cards]
PASS  Sold out event has a disabled Book control
SHOT  10-dashboard.png
PASS  Typing a filter calls the search endpoint
PASS  The URL keeps the filter  [http://127.0.0.1:5173/?name=fusion]
PASS  Filtering narrows the list  [1 of 2]
SHOT  11-filters.png
PASS  The date filter is accepted by the API  [HTTP 200]
PASS  A valid date filter shows no error state
PASS  The Events link clears the filter form
PASS  Back restores the filter inputs
PASS  Booking total follows the ticket count  [₹1,500.00]
SHOT  12-booking-dialog.png
SHOT  13-booking-toast.png
PASS  Seats drop after booking
PASS  My bookings lists the booking with a Cancel control
SHOT  14-my-bookings.png
SHOT  15-cancel-toast.png
PASS  Cancelled booking loses the Cancel control
PASS  Cancelling returns the seats
PASS  Deleting an event with a confirmed booking is refused  [HTTP 409]
PASS  Admin UI surfaces the blocked delete
SHOT  16-admin-delete-blocked.png
PASS  Mobile layout has no horizontal scroll  [0px]
SHOT  17-mobile-dashboard.png
PASS  Booking dialog fits a 375px screen  [343px]
SHOT  18-mobile-booking.png
SHOT  19-tablet-dashboard.png
PASS  Tablet layout has no horizontal scroll
PASS  320px layout has no horizontal scroll  [0px]
PASS  320px dashboard lists events
SHOT  20-mobile-320.png
PASS  No browser console errors

**31/31 browser checks passed.**
```

Note: a past start time is refused, so the run does not create a started event. The disabled
"Started" state is covered by the component test `disables Book for an event that already started`.
