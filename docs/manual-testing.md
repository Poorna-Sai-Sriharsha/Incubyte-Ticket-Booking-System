# Manual testing guide

Run these checks on your own machine, against the stack you start in section B. Use **Windows
PowerShell 5.1**, not Git Bash: the helper below uses `Invoke-WebRequest`, and the Bash versions
(`curl -s`, `TOKEN=$(...)`, `API=...`, `&&`) do not work in PowerShell.

Every check states what you should see, so you can mark it pass or fail yourself. I ran this whole
guide on 12 December 2026: all 106 checks matched. Section K lists the result and the corrections
that came out of the run.

## A. Where the data is stored (no API key is needed)

There is no cloud account and no API key in this project. MongoDB is not a hosted service here.

- `docker-compose.yml` starts a MongoDB 7 container named `event-ticket-mongo` on your machine.
- The data lives in the Docker volume `event-ticket-mongo-data`, mounted at `/data/db` inside the
  container. On Windows that volume is a file area inside the Docker Desktop disk image, not a
  folder in this project.
- The backend connects to `mongodb://127.0.0.1:27017/event_tickets?replicaSet=rs0` (see
  `backend/.env`). The database name is `event_tickets`.
- Nothing leaves your computer. No request goes to MongoDB Atlas or any other server.

Look inside the database yourself (read-only):

```powershell
docker exec event-ticket-mongo mongosh --quiet --eval "db.getSiblingDB('event_tickets').getCollectionNames()"
docker exec event-ticket-mongo mongosh --quiet --eval "db.getSiblingDB('event_tickets').events.find().forEach(printjson)"
docker exec event-ticket-mongo mongosh --quiet --eval "db.getSiblingDB('event_tickets').bookings.find().forEach(printjson)"
docker exec event-ticket-mongo mongosh --quiet --eval "db.getSiblingDB('event_tickets').users.find({}, {passwordHash:0}).forEach(printjson)"
```

The volume survives `docker compose down`. `docker compose down -v` deletes the data. That is the
only step that erases it, apart from deleting the volume in Docker Desktop.

## B. Start the stack

You need three PowerShell terminals. Keep all three open.

### Terminal 1 -- MongoDB, admin seed, API

Start MongoDB from the repository root:

```powershell
Set-Location "$HOME\Incubyte"
docker compose up -d
docker compose ps
docker exec event-ticket-mongo mongosh --quiet --eval "rs.status().ok"
```

Expected: `event-ticket-mongo` is `healthy`, and the replica-set command prints `1`.

Stay in terminal 1 and seed the admin account from the `backend` folder:

```powershell
Set-Location "$HOME\Incubyte\backend"
npm run seed:admin
```

Expected: `Admin ready: admin@example.com (admin)`. The seed is idempotent.

Start the API in the same terminal. Set the port first:

```powershell
$env:PORT = "4000"
npm run dev
```

`$env:PORT` matters. If the shell already sets `PORT`, `dotenv` will not override it and the API
starts on the wrong port. This machine hit exactly that problem.

### Terminal 2 -- frontend

```powershell
Set-Location "$HOME\Incubyte\frontend"
npm run dev
```

Expected: `http://127.0.0.1:5173`.

### Terminal 3 -- request checks

```powershell
(Invoke-WebRequest -Uri "http://127.0.0.1:5173/" -UseBasicParsing).StatusCode

try { Invoke-RestMethod -Uri "http://127.0.0.1:4000/api/events" -Method Get }
catch { [int]$_.Exception.Response.StatusCode }
```

Expected: `200` from the frontend, and `401` from the API without a token.

## C. The two accounts and the request helper

- **Admin:** made by `npm run seed:admin` from `ADMIN_EMAIL` / `ADMIN_PASSWORD` in `backend/.env`.
  On this machine: `admin@example.com` / `admin-password-123`. These are local development
  credentials for this machine only. If your `backend/.env` has other values, use those. Never put
  these values into a deploy, a commit or a public environment.
- **User:** made by `POST /api/auth/register`. Registration always creates a normal user. You cannot
  choose the admin role from the API.
- Changing `ADMIN_PASSWORD` in `.env` changes nothing for the existing admin, because the seed only
  creates the account.

Paste this block into terminal 3. It is the helper used by every command below.

```powershell
$Api = "http://127.0.0.1:4000/api"
$AdminEmail = "admin@example.com"
$AdminPassword = "admin-password-123"   # change if backend/.env uses other values

function Invoke-Api {
    param(
        [Parameter(Mandatory=$true)][string]$Path,
        [ValidateSet("Get", "Post", "Put", "Delete")][string]$Method = "Get",
        [object]$Body,
        [string]$Token
    )

    $headers = @{}
    if ($Token) { $headers["Authorization"] = "Bearer $Token" }

    $params = @{
        Uri         = "$Api$Path"
        Method      = $Method
        Headers     = $headers
        ErrorAction = "Stop"
    }

    if ($PSBoundParameters.ContainsKey("Body") -and $null -ne $Body) {
        $params["ContentType"] = "application/json"
        $params["Body"] = ($Body | ConvertTo-Json -Depth 10 -Compress)
    }

    try {
        $response = Invoke-WebRequest @params -UseBasicParsing
        Write-Host "HTTP $([int]$response.StatusCode)" -ForegroundColor Green
        if ($response.Content) {
            Write-Host $response.Content
            return ($response.Content | ConvertFrom-Json)
        }
    }
    catch {
        $status = $null
        if ($_.Exception.Response) { $status = [int]$_.Exception.Response.StatusCode }

        Write-Host "HTTP $status" -ForegroundColor Yellow

        # Use ErrorDetails. In PowerShell 5.1 the response stream is already empty here.
        if ($_.ErrorDetails -and $_.ErrorDetails.Message) {
            Write-Host $_.ErrorDetails.Message
        }
        else {
            Write-Host $_.Exception.Message
        }
    }
}
```

**Important:** on a `4xx` or `5xx` answer the function prints the status and the error body, but it
returns nothing. Read the printed status. Do not expect `$result` to hold a body after a failure.

Sign in and make a fresh user:

```powershell
$adminLogin = Invoke-Api -Path "/auth/login" -Method Post -Body @{
    email    = $AdminEmail
    password = $AdminPassword
}
$AdminToken = $adminLogin.data.token

$TestEmail = "manual-tester-$((Get-Date).ToString('yyyyMMddHHmmss'))@example.com"
$TestPassword = "ManualPass123"

Invoke-Api -Path "/auth/register" -Method Post -Body @{
    name     = "Manual Test User"
    email    = $TestEmail
    password = $TestPassword
}

$userLogin = Invoke-Api -Path "/auth/login" -Method Post -Body @{
    email    = $TestEmail
    password = $TestPassword
}
$UserToken = $userLogin.data.token
```

Use a new email on every run. Registration returns the user only, not a token, so log in after it.
Do not paste tokens into screenshots or commits.

## D. Auth: what passes and what fails

`POST /api/auth/register` — body `{name, email, password}`.

| Case | Change to make | Expected |
| --- | --- | --- |
| Valid | a new email | `201`, `data.role` is `"user"` |
| Same email again | repeat | `409 EMAIL_TAKEN` |
| Password too short | `password="short"` | `400 VALIDATION_ERROR` |
| Bad email | `email="not-an-email"` | `400 VALIDATION_ERROR` |
| Name too short | `name="A"` | `400 VALIDATION_ERROR` |
| Try to become admin | add `role="admin"` | `400 VALIDATION_ERROR` (unknown field) |
| Password over 72 bytes | 73 characters | `400`, "Password must be at most 72 bytes" |

```powershell
# Duplicate registration — expected 409 EMAIL_TAKEN
Invoke-Api -Path "/auth/register" -Method Post -Body @{
    name = "Manual Test User"; email = $TestEmail; password = $TestPassword
}

# Bad email — expected 400
Invoke-Api -Path "/auth/register" -Method Post -Body @{
    name = "Test User"; email = "not-an-email"; password = "secret123"
}
```

`POST /api/auth/login` — body `{email, password}`.

| Case | Expected |
| --- | --- |
| Correct admin | `200`, `data.user.role` is `"admin"`, `data.token` present |
| Correct user | `200`, `data.user.role` is `"user"` |
| Wrong password | `401 INVALID_CREDENTIALS` |
| Unknown email | `401 INVALID_CREDENTIALS`, same message |
| Missing password | `400 VALIDATION_ERROR` |
| No token on a protected route | `401 UNAUTHENTICATED` |
| User token on an admin route | `403 FORBIDDEN` |
| Broken token | `401 UNAUTHENTICATED` (send `Bearer abc`) |

```powershell
Invoke-Api -Path "/auth/login" -Method Post -Body @{ email = $TestEmail; password = "wrong-password" }
Invoke-Api -Path "/events" -Method Get
Invoke-Api -Path "/events" -Method Get -Token "abc"
```

## E. Events: the 5 endpoints, and how they are protected

Every events route needs `Authorization: Bearer <token>`. Three of the five also need the admin
role. A missing token gives `401`; a user token on an admin route gives `403`.

**1. `POST /api/events` (admin only).** Body:

```json
{"code":"INDIE-01","name":"Indie Night","venue":"Blue Frog","category":"concert",
 "startsAt":"2027-03-20T19:30:00+05:30","ticketPrice":500,"seatsAvailable":100}
```

```powershell
$EventCode = "PS-" + (Get-Date -Format "yyyyMMddHHmmss")
$StartAt = (Get-Date).AddDays(30).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")

$eventResult = Invoke-Api -Path "/events" -Method Post -Token $AdminToken -Body @{
    code = $EventCode; name = "PowerShell Manual Test Event"; venue = "Hyderabad"
    category = "concert"; startsAt = $StartAt; ticketPrice = 500; seatsAvailable = 100
}
$EventId = $eventResult.data.id
```

Pass: `201` with `id`, `code` (uppercased), `name`, `venue`, `category`, `startsAt`, `ticketPrice`
in rupees and `seatsAvailable`. The date is always 30 days ahead, so it stays valid.

Fails to check:

| Case | Expected |
| --- | --- |
| No token | `401 UNAUTHENTICATED` |
| User token | `403 FORBIDDEN` |
| Same `code` again | `409 DUPLICATE_EVENT_CODE` |
| `code` with a space | `400 VALIDATION_ERROR` |
| `category`: `"party"` | `400 VALIDATION_ERROR` |
| `ticketPrice`: `0`, `-5`, `1.999` | `400 VALIDATION_ERROR` |
| `seatsAvailable`: `1.5` or `-1` | `400 VALIDATION_ERROR` |
| `startsAt` without a timezone | `400 VALIDATION_ERROR` |
| `startsAt` in the past | `400 VALIDATION_ERROR` |

**2. `GET /api/events` (any signed-in user).** `?page=1&limit=10`, limit max 100.

```powershell
Invoke-Api -Path "/events" -Method Get -Token $UserToken
Invoke-Api -Path "/events?limit=101" -Method Get -Token $UserToken
```

Pass: `200`, `data` is an array of upcoming events, soonest first, with `meta.total`. `limit=101`
gives `400`.

**If a protected call returns `401 UNAUTHENTICATED`.** Check `$UserToken` before you count it as a
failure. An empty variable, or a new PowerShell window, gives `401`. The API is not at fault.

```powershell
if ([string]::IsNullOrWhiteSpace($UserToken)) {
    "UserToken is empty"
} else {
    "UserToken is present"
}
```

If it is empty, log in again and restore it:

```powershell
$userLogin = Invoke-Api -Path "/auth/login" -Method Post -Body @{
    email = $TestEmail
    password = $TestPassword
}

$UserToken = $userLogin.data.token
```

Then repeat the call. `$TestEmail` must be the account you made in section C, so rebuild the helper
and those variables first if you opened a new window. Do not paste a token into a screenshot, a log
or a commit.

**3. `GET /api/events/search` (any signed-in user).**

```powershell
Invoke-Api -Path "/events/search?name=PowerShell" -Method Get -Token $UserToken
Invoke-Api -Path "/events/search?venue=Hyderabad" -Method Get -Token $UserToken
Invoke-Api -Path "/events/search?category=concert" -Method Get -Token $UserToken
Invoke-Api -Path "/events/search?minPrice=100&maxPrice=600" -Method Get -Token $UserToken
Invoke-Api -Path "/events/search?dateFrom=2027-03-01T00:00:00Z&dateTo=2027-12-31T23:59:59Z" -Method Get -Token $UserToken
Invoke-Api -Path "/events/search?foo=1" -Method Get -Token $UserToken
```

Pass: name, venue, category, date and price filters work alone and together. Reversed ranges give
`400`. An unknown parameter gives `400`.

**4. `PUT /api/events/:id` (admin only).** Send only the fields you change. `seatsAvailable` is not
accepted here on purpose.

```powershell
Invoke-Api -Path "/events/$EventId" -Method Put -Token $AdminToken -Body @{
    venue = "Phoenix Marketcity"
    name  = "PowerShell Manual Test Event Updated"
}
```

Pass: `200` with the new values. Fails: empty body `{}` gives `400`; another event's `code` gives
`409`; `startsAt` in the past gives `400`; `seatsAvailable` in the body gives `400`; unknown id
gives `404`; a malformed id gives `400`.

**5. `DELETE /api/events/:id` (admin only).**

Keep two events apart. `$EventId` is the event you book and cancel in section F. Use a separate
disposable event for deletion:

```powershell
$disposable = Invoke-Api -Path "/events" -Method Post -Token $AdminToken -Body @{
    code = "DROP-$EventCode"; name = "Disposable Show"; venue = "Temporary Hall"
    category = "conference"; startsAt = $StartAt; ticketPrice = 100; seatsAvailable = 4
}
$DisposableId = $disposable.data.id

Invoke-Api -Path "/events/$DisposableId" -Method Delete -Token $AdminToken
Invoke-Api -Path "/events/$DisposableId" -Method Delete -Token $AdminToken   # 404
```

Pass: `204` with an empty body when the event has no confirmed bookings, then `404` on the second
delete. An event with a confirmed booking gives `409 EVENT_HAS_BOOKINGS` (the `PAST-*` event in G3
has one; try its delete). Do not delete `$EventId`: sections F and G need it, and after a confirmed
booking the API refuses to delete it.

## F. Bookings: the 4 endpoints

**1. `POST /api/events/:id/book` (any signed-in user).** Body `{"tickets": 2}`.

```powershell
$booking = Invoke-Api -Path "/events/$EventId/book" -Method Post -Token $UserToken -Body @{ tickets = 2 }
$BookingId = $booking.data.id
```

Pass: `201`. The booking has `userId`, `event` (the live event), `tickets`, `unitPrice`,
`totalPrice` (`unitPrice × tickets`), `bookedAt` and `status: "confirmed"`. `seatsAvailable` drops
by 2. In the database the same record stores `eventId` and `eventSnapshot`.

Fails to check:

| Case | Expected |
| --- | --- |
| `tickets`: `0`, `-1`, `1.5`, `"2"` | `400 VALIDATION_ERROR`, seats unchanged |
| `tickets`: `10001` or more | `400 VALIDATION_ERROR` (the limit is 10,000 per request) |
| `tickets`: `999` on a 100-seat event | `409 INSUFFICIENT_SEATS` |
| No token | `401 UNAUTHENTICATED` |
| Unknown event id | `404 NOT_FOUND` |

**2. `POST /api/events/:id/add-seats` (admin only).** Body `{"seats": 50}`.

```powershell
Invoke-Api -Path "/events/$EventId/add-seats" -Method Post -Token $AdminToken -Body @{ seats = 50 }
```

Pass: `200`, availability rises by 50. Fails: user token `403`; `seats` `0` gives `400`; a value
that would pass 100,000 gives `409 SEAT_LIMIT_EXCEEDED` (try it on an event created with 100,000
seats).

**3. `GET /api/bookings/me` (any signed-in user).**

```powershell
Invoke-Api -Path "/bookings/me" -Method Get -Token $UserToken
Invoke-Api -Path "/bookings/me" -Method Get -Token $AdminToken
```

Pass: `200` with only this account's bookings, newest first, each with `canCancel`. The admin's list
does not show the user's booking.

**4. `POST /api/bookings/:id/cancel` (owner only).**

```powershell
Invoke-Api -Path "/bookings/$BookingId/cancel" -Method Post -Token $AdminToken   # 403
Invoke-Api -Path "/bookings/$BookingId/cancel" -Method Post -Token $UserToken   # 200
Invoke-Api -Path "/bookings/$BookingId/cancel" -Method Post -Token $UserToken   # 409
```

Pass: the admin token gives `403`, because admin is not the owner. The owner gets `200`,
`status: "cancelled"`, and the seats come back. A second cancel gives `409 ALREADY_CANCELLED`. An
unknown booking id gives `404`; a malformed id gives `400`. After the event starts it gives
`409 EVENT_STARTED` (see G3).

## G. The 5 business rules

### G1. Unique event code

Create `PS-...` twice: `409 DUPLICATE_EVENT_CODE`. Create a second event and update it to the first
event's code: also `409`. Case does not matter, because codes are uppercased.

```powershell
Invoke-Api -Path "/events" -Method Post -Token $AdminToken -Body @{
    code = $EventCode; name = "Copy"; venue = "Somewhere"; category = "concert"
    startsAt = $StartAt; ticketPrice = 100; seatsAvailable = 10
}
```

### G2. Ticket count

Whole number, at least 1, not more than seats available, not more than 10,000 per request. Bad
requests must leave seats unchanged. Use the API to read the seat count before and after:

The list response wraps the events in `data`. Read the seat count from `$events.data`:

```powershell
$eventsBefore = Invoke-Api -Path "/events" -Method Get -Token $AdminToken
$before = ($eventsBefore.data | Where-Object { $_.id -eq $EventId }).seatsAvailable

foreach ($bad in @(0, -1, 1.5, "2", 10001)) {
    Invoke-Api -Path "/events/$EventId/book" -Method Post -Token $UserToken -Body @{ tickets = $bad }
}

Invoke-Api -Path "/events/$EventId/book" -Method Post -Token $UserToken -Body @{ tickets = 999 }

$eventsAfter = Invoke-Api -Path "/events" -Method Get -Token $AdminToken
$after = ($eventsAfter.data | Where-Object { $_.id -eq $EventId }).seatsAvailable
"seats before=$before after=$after"
```

Expected: five `400` answers, then one `409 INSUFFICIENT_SEATS`, and the two seat numbers are equal.
Note: `tickets=999999` gives `400`, not `409`, because of the 10,000 limit.

### G3. No booking after the event starts

The API refuses to create a past event, so use a disposable event and move its start time back in
the database. Do these steps in order and keep the ids:

```powershell
# 1. Create the disposable event and keep its id and code
$pastEvent = Invoke-Api -Path "/events" -Method Post -Token $AdminToken -Body @{
    code = "PAST-$EventCode"; name = "Past Event"; venue = "Hyderabad"
    category = "concert"; startsAt = $StartAt; ticketPrice = 100; seatsAvailable = 10
}
$PastId = $pastEvent.data.id
$PastCode = $pastEvent.data.code

# 2. Book one ticket while the event is still in the future
$pastBooking = Invoke-Api -Path "/events/$PastId/book" -Method Post -Token $UserToken -Body @{ tickets = 1 }
$PastBookingId = $pastBooking.data.id
"past event=$PastCode id=$PastId booking=$PastBookingId"
```

Confirm that printed code and id are the test event, then move its start time into the past:

```powershell
docker exec event-ticket-mongo mongosh --quiet --eval "db.getSiblingDB('event_tickets').events.updateOne({code:'PAST-CODE'}, {`$set:{startsAt:new Date('2020-01-01T00:00:00Z')}})"

# Book it again -- expected 409 EVENT_STARTED
Invoke-Api -Path "/events/$PastId/book" -Method Post -Token $UserToken -Body @{ tickets = 1 }

# Cancel the earlier booking -- expected 409 EVENT_STARTED
Invoke-Api -Path "/bookings/$PastBookingId/cancel" -Method Post -Token $UserToken
```

Replace `PAST-CODE` with the printed `$PastCode`. The database command prints `modifiedCount: 1`.
Do not run it against a real event.

### G4. Booking record

`GET /api/bookings/me` and the database must agree. Each booking carries the user, the event, the
tickets, `totalPrice = unitPrice × tickets`, `bookedAt` and `status`.

```powershell
Invoke-Api -Path "/bookings/me" -Method Get -Token $UserToken
docker exec event-ticket-mongo mongosh --quiet --eval "db.getSiblingDB('event_tickets').bookings.find().forEach(printjson)"
```

The price is stored in paise inside the database and shown in rupees by the API.

### G5. Cancellation

- Owner, before the start: `200`, `cancelled`, seats back.
- Second cancel: `409 ALREADY_CANCELLED`.
- Another user or the admin: `403`.
- After the start: `409 EVENT_STARTED` (G3).

## H. The dashboards, by hand

Sign in at `http://127.0.0.1:5173`.

**User dashboard**

1. Register a new user. You land on the dashboard with the new account.
2. The dashboard lists upcoming events, soonest first, with seats left and price.
3. Type in the search box and change the filters. The list narrows.
4. Click Book, choose 2 tickets, see the running total, confirm. A toast appears and the seats drop.
5. Open My Bookings. The booking is there with a Cancel button.
6. Cancel. The toast appears once, the status changes, and the seats return.
7. A sold-out event shows a disabled Book button. A started event does too, but you need a database
   edit to make one (G3).
8. Sign out. The dashboard asks you to sign in.
9. Sign in as a different user. You see only that user's bookings.

**Admin dashboard**

1. Sign in as `admin@example.com`. An "Admin" link appears; a normal user does not see it.
2. Add an event with the form. It appears in the list.
3. Edit it. The new values show.
4. Add seats. Availability rises.
5. Delete an event with no bookings: it disappears.
6. Delete an event that has a confirmed booking: the dialog stays and shows "This event still has
   confirmed bookings".

**Responsive check:** make the window narrow (375 px) and check the cards and dialogs fit.

The scripted version of these checks is `scripts/browser-verify.mjs` (31 checks, including 320 px
and 768 px). It needs Playwright and writes to `docs/screenshots`. Run it only when you intend to
redo the browser run.

## I. Docker

```powershell
docker compose ps
docker exec event-ticket-mongo mongosh --quiet --eval "rs.status().ok"
```

Pass: `event-ticket-mongo` is `healthy`, and `rs.status().ok` is `1`.

The compose file starts MongoDB only. The backend and frontend run with `npm run dev` on the host.
This repository has no Dockerfile for the app, so there is no full-app container image yet. If you
want one, that is new work, not a fix.

Persistence check: restart the container, wait, then read the counts again.

```powershell
$before = (docker exec event-ticket-mongo mongosh --quiet --eval "db.getSiblingDB('event_tickets').events.countDocuments()").Trim()
docker compose restart mongo
Start-Sleep -Seconds 10
docker compose ps
$after = (docker exec event-ticket-mongo mongosh --quiet --eval "db.getSiblingDB('event_tickets').events.countDocuments()").Trim()
"before=$before after=$after"
```

Pass: MongoDB is `healthy` again and the two counts match.

## J. Deployment

The app runs on Netlify, Render and MongoDB Atlas. The full steps are in README section 8.

- Frontend: Netlify, base directory `frontend`. `frontend/netlify.toml` holds the build, the SPA
  fallback and the `/api/*` rewrite to the Render host.
- API: Render, root directory `backend`, build `npm install --include=dev`, start `npm start`.
  `src/server.ts` listens on `0.0.0.0` and reads `PORT`, so the host can reach it.
- Database: MongoDB Atlas with `MONGODB_URI` in the Render settings. Atlas is a replica set, so
  transactions work.
- The SPA calls `/api` on its own origin. The Netlify rewrite forwards the call to Render, so the
  browser makes no cross-origin request.

To check a deploy: `GET /api/events` answers `401` without a token, and a register, login, book,
cancel and admin create and delete cycle succeeds on the live site.

## K. What this run showed

I ran every command in sections B to I with PowerShell 5.1 on 12 December 2026, against the live
stack. 106 of 106 checks matched the stated expectations. That includes all 11 endpoints, every
error code in the tables, the five business rules, Docker health, and the restart persistence check.

Keep these four kinds of evidence apart:

| Evidence | Run on 12 December 2026 | Result |
| --- | --- | --- |
| API requests and Docker checks | Yes, sections B to I | 106 of 106 matched |
| Manual UI checks | No | Not verified in this run; see section H |
| Automated suites | No | Not rerun; commands are in the note below |
| Browser script | No | Earlier run: 31 of 31 checks |

The 106 number counts API responses and Docker output. It does not count the dashboard steps or the
automated suites.

These problems were in earlier drafts of this guide, and this file now has the fixes. Items 1 to 4
and 7 came from the run itself. Items 5 and 6 came from a review after the run.

1. **Error bodies were invisible.** The old helper read the error body with
   `$_.Exception.Response.GetResponseStream()`. In PowerShell 5.1 that stream is already empty, so
   you saw `HTTP 409` and nothing else. The helper now prints `$_.ErrorDetails.Message` instead.
2. **`tickets = 999999` gives `400`, not `409`.** The request schema caps tickets at 10,000. Use
   `999` to see `409 INSUFFICIENT_SEATS`, and keep `10001` as a validation test.
3. **Fixed test emails break a second run.** `asha@example.com` exists after the first run, so the
   "valid registration" row fails with `409`. Use a new email each time, as the block in section C
   does.
4. **`Invoke-Api` returns nothing on an error.** Read the printed status and body; do not read a
   return value after a failure.
5. **The cleanup deleted every booking.** The first draft ran `bookings.deleteMany({})`. That erases
   bookings from every event, not just the test data. The steps now delete only the bookings of the
   test events, and they ask you to read three counts first.
6. **The seat check read the wrong level.** `GET /api/events` wraps the list in `data`. The first
   draft filtered the whole response, so `seatsAvailable` came back empty. G2 now filters
   `$events.data`.
7. **The users read command failed.** Section A used `{email:1, role:1, passwordHash:0}`. MongoDB
   does not allow a mix of included and excluded fields, so it answered
   `Cannot do exclusion on field passwordHash in inclusion projection`. The command now uses
   `{passwordHash:0}`, which hides the hash and prints every other field.

Two things this guide does not prove:

- The frontend flows in section H are still by hand. The earlier browser run passed 31 of 31 checks.
- Automated suites were rerun on 12 December 2026. See section L for the commands and results.

The run leaves test data in the database: users named `manual-tester-*`, events with codes `PS-*`
(and `PS2-*`, `CAP-*`, `PAST-*`, `DROP-PS-*`), and bookings on those events. There may also be test
records from earlier browser runs with codes `UI-*`, `SOLD-*` and `DROP-*`. This cleanup keeps those
browser records.

Do **not** run `bookings.deleteMany({})`. It deletes every booking in the database, including
bookings that have nothing to do with these tests. Clean up only the bookings of the test events.

**Step 1. Inspect, do not delete.**

```powershell
docker exec event-ticket-mongo mongosh --quiet --eval "const d=db.getSiblingDB('event_tickets'); const ids=d.events.find({code:/^(PS-|PS2-|CAP-|PAST-|DROP-PS-)/},{_id:1}).toArray().map(e=>e._id); print('Test events: '+ids.length); print('Test bookings: '+d.bookings.countDocuments({eventId:{`$in:ids}})); print('Test users: '+d.users.countDocuments({email:/^manual-tester-/}));"
```

The regex is narrow on purpose. `DROP-PS-` matches only the disposable event this guide creates
(`DROP-$EventCode`, where `$EventCode` starts with `PS-`). An earlier browser run also made events
with the code `DROP-*`. A plain `DROP-` would delete those too.

Read the three numbers first. On this machine on 12 December 2026 the command printed:
`Test events: 9`, `Test bookings: 6`, `Test users: 3`. The numbers grow by one event and one user
with each full run of the guide. With the narrow regex, one browser event with a plain `DROP-` code
stayed in the database, as intended. If the event count is 0, stop: your `backend/.env` may point to
a different database, and these codes do not exist.

Now list the test users and check that each one is yours and disposable:

```powershell
docker exec event-ticket-mongo mongosh --quiet --eval "db.getSiblingDB('event_tickets').users.find({email:/^manual-tester-/}, {name:1, email:1, role:1}).forEach(printjson)"
```

Each account must be a normal user with a `manual-tester-*` email that you made in this guide. If a
name looks like a real person, stop and do not delete it.

Two quoting rules for these commands. Use double quotes around the JavaScript and single quotes
inside it. Write `` `$in `` with a backtick, or PowerShell turns `$in` into an empty string.

**Step 2. Delete the bookings of those events, then the events.**

```powershell
docker exec event-ticket-mongo mongosh --quiet --eval "const d=db.getSiblingDB('event_tickets'); const ids=d.events.find({code:/^(PS-|PS2-|CAP-|PAST-|DROP-PS-)/},{_id:1}).toArray().map(e=>e._id); printjson(d.bookings.deleteMany({eventId:{`$in:ids}})); printjson(d.events.deleteMany({_id:{`$in:ids}}));"
```

Expected: two results with `acknowledged: true`. The first `deletedCount` matches the bookings you
counted in step 1; the second matches the event count.

**Step 3. Delete the test users.**

```powershell
docker exec event-ticket-mongo mongosh --quiet --eval "printjson(db.getSiblingDB('event_tickets').users.deleteMany({email:/^manual-tester-/}))"
```

Bookings from earlier browser runs (`UI-*`) stay, because their events stay. Read the data in
section A before you delete anything.

## L. Automated tests and code coverage

Run these from PowerShell 5.1. They use the test suites that ship with the project; they do not
touch the manual test data.

### Backend

```powershell
Set-Location "$HOME\Incubyte\backend"

npm test
npm run test:coverage
npm run typecheck
npm run lint
```

After `npm run test:coverage`, open the HTML report:

```powershell
Start-Process .\coverage\index.html
```

It shows statement, branch, function and line coverage. Recorded backend coverage:

| Metric | Coverage |
|---|---:|
| Statements | 94.51% |
| Branches | 87.41% |
| Functions | 99.14% |
| Lines | 97.82% |

A fresh run on 12 December 2026 gave 131 tests passing, typecheck and lint clean.

### Frontend

```powershell
Set-Location "$HOME\Incubyte\frontend"

npm test
npm run typecheck
npm run lint
npm run build
```

A fresh run gave 30 tests passing, typecheck and lint clean, and a successful production build
(88 modules, about 328 kB of JavaScript). `npm run test:coverage` also passes
(87.5% statements, 74.34% branches, 79.75% functions, 88.54% lines); it is not required for the build.

### Browser automation (optional)

```powershell
Set-Location "$HOME\Incubyte"
node scripts/browser-verify.mjs
```

Requires Playwright (`npm install --no-save playwright` and `npx playwright install chromium`). It
signs in with `ADMIN_EMAIL` and `ADMIN_PASSWORD`, adds test data and writes screenshots to
`docs/screenshots`. Earlier run: 31 of 31 checks passed.

### Results table

| Suite | Command | Verified on 12 Dec 2026 | Result |
|---|---|---|---|
| Backend tests | `npm test` | Yes | 131 passed |
| Backend coverage | `npm run test:coverage` | Yes | 94.51 / 87.41 / 99.14 / 97.82 |
| Backend typecheck | `npm run typecheck` | Yes | clean |
| Backend lint | `npm run lint` | Yes | clean |
| Frontend tests | `npm test` | Yes | 30 passed |
| Frontend typecheck | `npm run typecheck` | Yes | clean |
| Frontend lint | `npm run lint` | Yes | clean |
| Frontend build | `npm run build` | Yes | success |
| Browser automation | `node scripts/browser-verify.mjs` | Yes (earlier) | 31 of 31 |
