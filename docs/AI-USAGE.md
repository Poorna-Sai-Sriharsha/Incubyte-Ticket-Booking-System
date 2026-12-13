# My AI Usage

I used three AI tools during this assessment: **Freebuff, Claude, and ChatGPT**. Each tool had a
different role in the development and verification process. However, I also made the technical
decisions, reviewed the implementation, and personally tested the application.

## Tools at a glance

| Tool | What I used it for |
|---|---|
| **Freebuff** | My primary development tool. I used it to build almost the entire application, including the backend, frontend, tests, scripts, documentation, and Git commits. I also used it for verification passes and implementing fixes. |
| **Claude (claude.ai)** | Helped me plan the application and prepare the master build prompt. Later, I used Claude to review the repository, identify problems, and suggest improvements. |
| **ChatGPT** | I used ChatGPT for independent reviews of the completed application. This helped me compare findings with Claude's reviews and identify issues that needed further investigation. |

## Step 1: Planning - Claude

I started by giving Claude the assessment PDF and the TDD reference articles I had collected. I
explained the technology stack I wanted to use: Node.js with TypeScript and Express, MongoDB, and
React with Tailwind CSS.

I chose MongoDB because I was already comfortable working with it.

With Claude's help, I prepared a detailed master prompt that covered the complete application
requirements, including:

- The API endpoints and expected behaviour from the assessment.
- The Red, Green, Integrate, Refactor, Integrate development and commit workflow.
- Preventing two users from booking the same remaining seats through atomic updates and database
  transactions.
- Authentication, authorization, validation, and other security requirements.
- Database models and application architecture.
- Development phases and testing expectations.
- API response examples, accessibility requirements, transaction retries, and final end-to-end
  verification using the real database.

The master build prompt is available in `prompts/01-master-prompt.md`.

## Step 2: Building the application - Freebuff

After preparing the master prompt, I used it as the main instruction for building the application in
Freebuff.

Freebuff was my primary coding tool and helped implement almost the entire application, phase by
phase. This included the initial project setup, authentication, event management, search and
filters, ticket booking, cancellation, the React frontend, automated tests, scripts, and
documentation.

I followed the development in stages. I reviewed the output of each phase and then instructed the
tool to continue with the next part.

I also maintained the Git history throughout development and kept the work in separate commits. The
repository holds 30 commits in total: the red and green pairs for the main work stay, and small fixes
and document edits are folded into them. Every AI-assisted commit names the tools in a co-author
trailer.

The intention was to maintain a clear record of how the application developed, rather than
presenting it as a project written in one step.

## Step 3: Manual testing I performed myself

Along with the automated tests, **I personally tested the application manually**. I started MongoDB,
the backend API, and the frontend locally and went through the application and its API endpoints to
check whether they behaved as expected.

I did not simply check whether an endpoint returned a response. I checked the HTTP status codes,
response data, error messages, and relevant database records.

Some of the scenarios I tested included:

- Registering a new user and checking that registration creates a normal user.
- Logging in as both the admin and a normal user.
- Checking that protected endpoints reject requests without a valid authentication token.
- Trying incorrect login credentials and invalid registration inputs.
- Creating, listing, searching, and updating events.
- Testing search filters for event name, venue, category, date range, and price range.
- Checking that invalid search parameters are rejected.
- Booking tickets and verifying the booking details and total price.
- Checking that available seats decrease after a booking and increase when the admin adds seats.
- Trying invalid ticket quantities, including zero, negative values, decimal values, and values
  exceeding the available seats.
- Checking that a booking is rejected when there are insufficient seats.
- Viewing bookings as the logged-in user and checking that users cannot access another user's
  bookings.
- Cancelling a booking as its owner, trying to cancel it again, and checking that another user
  cannot cancel it.
- Checking that duplicate event codes are rejected.
- Testing booking and cancellation restrictions for events that have already started.
- Comparing API responses with the corresponding MongoDB records.
- Checking the MongoDB Docker container and database persistence.

I also went through the application in the browser as a normal user and as the admin to check the
main user flows and interface behaviour.

The detailed steps and results are recorded in `docs/manual-testing.md`. In the manual run documented
on December 12, 2026, **106 API and Docker checks passed with no failures**. This result belongs to
that particular manual testing run and is separate from the automated test and browser-verification
results.

## Step 4: Review and verification rounds

After the main implementation, I used Claude, ChatGPT, and Freebuff for multiple review and
verification rounds.

I asked the tools to inspect the repository as strict reviewers rather than assuming that the
application was complete. I focused on correctness, security, database transactions, frontend
behaviour, test coverage, documentation, and whether the implementation actually satisfied the
assessment requirements.

When the reviews identified issues, I investigated them and used Freebuff to implement the necessary
fixes. I then checked the changes through tests or verification scripts.

Some of the genuine issues identified during these reviews included:

- Only 50 events were being displayed on the dashboard instead of loading all upcoming events.
- My Bookings displayed outdated event details after an admin edited an event.
- Date filters used UTC calendar days instead of the user's local calendar day.
- Oversized requests and blocked CORS origins were incorrectly resulting in 500 errors.
- Previous users' booking data could remain in the frontend query cache after signing out or
  switching accounts.
- Past event start times were accepted during event updates.
- The example environment configuration allowed the application to start with an empty or weak JWT
  secret.
- The example CORS configuration allowed only `localhost`, causing requests from `127.0.0.1` to be
  rejected.
- The browser verification script used an ambiguous selector and could fail inconsistently.

I did not accept a review finding or a suggested fix just because an AI tool reported it
confidently. I checked the relevant code and reproduced issues where possible. I also checked the
results after fixes rather than assuming that a change had solved the problem.

The verification prompts and recorded checks are available in `prompts/02-verification-prompts.md`.

## Step 5: Automated and final verification

Freebuff helped implement and run the automated tests and verification scripts. I reviewed the
results and used Claude and ChatGPT for additional independent reviews.

The repository contains separate reports for different types of verification:

| Document | Purpose |
|---|---|
| `docs/test-report.md` | Backend and frontend automated test results and coverage. |
| `docs/e2e-verification.md` | End-to-end API verification results. |
| `docs/browser-verification.md` | Real browser verification using Playwright. |
| `docs/manual-testing.md` | Manual testing steps and results from my own testing. |
| `docs/requirements-traceability.md` | Mapping of assessment requirements to implementation files and tests. |

These are separate verification activities, so their results should not be treated as one combined
test count.

## Decisions I made myself

Although I used AI tools extensively, I made several decisions throughout the project:

- I chose the technology stack and the separation between the backend and frontend.
- I chose MongoDB based on my existing experience with it.
- I reviewed the implementation at each development stage and decided when to proceed.
- I decided to keep the red and green commits for the main work and fold the small fixes and
document edits into them, instead of squashing everything into one commit.
- I decided which review findings needed to be fixed and which suggestions were outside the
  assessment scope.
- I decided not to introduce unnecessary features that were not required by the assessment.
- I documented the TDD deviations instead of hiding them. These include authentication tests being
  added in the same commit as the implementation, cancellation code being written before its tests,
  and some frontend screens and their tests being introduced together. There were also no
  `refactor:` commits in the initial development history.

I wanted the repository and its documentation to reflect what actually happened during development,
including areas where the process did not follow the intended TDD workflow perfectly.

## AI conversation history

The assessment asks for the original AI conversation exports, or complete copies of conversations
where a tool does not support exporting them.

The current `prompts/` folder contains the following records:

| File | Tool / source | What it contains |
|---|---|---|
| `prompts/01-master-prompt.md` | Claude-assisted planning | The master build prompt used to guide the application development. |
| `prompts/02-verification-prompts.md` | Claude and ChatGPT review instructions | Rewritten review prompts and recorded verification commands. |

**Important:** These two files are prompt records, not complete original AI conversation exports. I
do not currently have complete original exports of every Freebuff, Claude, and ChatGPT session used
during this assessment.

I have not presented reconstructed or rewritten conversations as original exports. The remaining
work is to add the complete original session exports or complete conversation copies for each tool,
clearly labelled with the tool name. Until those are added, the AI conversation-history requirement
should be considered incomplete.

## My reflection

Before starting this assessment, I did not have a clear understanding of the Test-Driven Development
(TDD) approach or how to follow it properly in a real-world application. I first read articles and
reference materials about TDD to understand how the process works, especially the Red, Green, and
Refactor cycle.

After understanding the basic approach, I shared the articles and what I had learned with the AI
tools. I explained that I wanted the entire application to be developed by following this TDD
approach, along with the assessment requirements, technology stack, and other technical decisions. I
included these instructions in the master prompt and used it to guide the development.

I used Freebuff as my primary development tool to build the application using that master prompt. I
followed the development phase by phase, reviewed the output, and instructed it to continue. I also
used Claude and ChatGPT to review the implementation, identify problems, and verify the fixes.

One important thing I learned is that using AI to build an application does not mean I can simply
trust everything it produces. During the review and manual testing process, I found that some
implementations needed corrections. I had to check the actual API responses, test different
scenarios, examine database records, and make sure the fixes worked as expected.

I also realised that understanding the development process is just as important as getting the
application working. Although I initially learned TDD through articles and used AI tools to help
apply it throughout the project, I also discovered that I did not follow the TDD sequence perfectly
in every part of the implementation. I have documented those deviations rather than hiding them.

Overall, this assessment gave me practical exposure to TDD, full-stack application development,
automated testing, manual API testing, code reviews, Git workflows, and the process of verifying
AI-generated code. In my future projects, I want to improve my understanding of TDD and become more
confident in writing tests and implementing the application step by step myself.
