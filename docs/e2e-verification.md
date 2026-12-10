# End-to-end verification against the running stack

API: http://127.0.0.1:4000/api · SPA: http://127.0.0.1:5173

| Result | Check | Observed |
| --- | --- | --- |
| PASS | Register a normal user | 201 |
| PASS | Registered user is not an admin | user |
| PASS | Duplicate email is rejected | 409 |
| PASS | Registration rejects a role field | 400 |
| PASS | Login returns a token | 200 |
| PASS | Wrong password gives 401 | 401 |
| PASS | Seeded admin can log in | 200 |
| PASS | Seeded account has the admin role | admin |
| PASS | Admin creates an event | 201 |
| PASS | Duplicate event code is rejected | 409 |
| PASS | A normal user cannot create an event | 403 |
| PASS | User lists upcoming events | 200 |
| PASS | List is wrapped in data and meta | true |
| PASS | Search filters by name, category and price | 200 |
| PASS | Search finds the event | true |
| PASS | Reversed price range is rejected | 400 |
| PASS | Booking two tickets succeeds | 201 |
| PASS | Booking total uses the price at booking | 999 |
| PASS | Seats drop by the tickets booked | 3 |
| PASS | Booking more tickets than seats is rejected | 409 |
| PASS | Failed booking leaves the seats unchanged | 3 |
| PASS | A string ticket count is rejected | 400 |
| PASS | A started event cannot be booked | 409 |
| PASS | Started booking uses the EVENT_STARTED code | EVENT_STARTED |
| PASS | My bookings are listed | 200 |
| PASS | canCancel is true before the start | true |
| PASS | Cancelling another user's booking is refused | 403 |
| PASS | The owner can cancel before the start | 200 |
| PASS | Cancelled booking reports canCancel false | false |
| PASS | Cancelling returns the seats | 5 |
| PASS | A booking cannot be cancelled twice | 409 |
| PASS | Normal user event create stays forbidden | 403 |
| PASS | Normal user update is forbidden | 403 |
| PASS | Normal user add-seats is forbidden | 403 |
| PASS | Update refuses seatsAvailable | 400 |
| PASS | Admin adds seats | 10 |
| PASS | Admin updates an event | 200 |
| PASS | Delete without confirmed bookings succeeds | 204 |
| PASS | Deleting a missing event returns 404 | 404 |
| PASS | Cancelled history survives the event deletion | E2E-1796924958762-A |
| PASS | Events require a token | 401 |
| PASS | SPA serves the app shell | 200 |
| PASS | SPA mounts React | true |

**43/43 checks passed.**
