# Question queue: plan

How a question typed on the web page reaches the open Claude Code session, and how the
answer gets back. Double-click "draw the level below" uses the same queue.

Status: built, and used live in one session. Waking an idle session is still unproven.

## The idea

**The queue is the truth. The socket is only the doorbell.**

Claude Code gives each open session a private inbox: a Unix socket that local programs can
post to ([cross-session messaging](https://code.claude.com/docs/en/cross-session-messaging.md)).
Our server posts "something is waiting" there. Claude then asks the queue what it is. If a
message is late, repeated or lost, no question is lost.

```
Browser            Server (owns the queue)              Claude (your open session)
   | ask question ------> | save q7: queued                 |
   |                      | ---- socket: "1 waiting" -----> | wakes
   |                      | <-------- digger take --------- |
   | <-- "Working" ------ | q7: working                     | reads code
   | <-- "Reading auth" - | <------ digger progress ------- |
   | <-- answer --------- | <------- digger answer -------- |
   |                      |                                 | takes next, or goes idle
```

## The doorbell

Claude Code gives the session's commands two environment variables:
`CLAUDE_CODE_MESSAGING_SOCKET` (where the inbox is) and `CLAUDE_CODE_MESSAGING_TOKEN` (a
secret). The server inherits both because the session starts it. To ring, it connects,
writes two lines of JSON and disconnects:

```
{"type":"auth","token":"<token>"}
{"type":"user","message":{"role":"user","content":"Code Digger: 1 waiting (ring 12). Run digger take."}}
```

| How the inbox behaves | What we do |
|---|---|
| Messages from the session's own child processes are delivered by default | The session itself starts the server |
| If you set `crossSessionInbound` to `hold` or `refuse`, that applies instead | Respect it. The skill never changes this setting |
| Identical repeats within a short time are dropped | Every ring has its own number |
| Bursts are limited | One ring at a time: no new ring until Claude runs `take`, or 5 minutes pass |
| Messages arrive between tool calls when Claude is busy | Claude finishes your terminal task first, then opens the queue |
| The socket sends no reply | Only `take` proves that a ring arrived |
| Messages are marked as not coming from you | A page question can never approve anything (see Safety) |

### What we tested

On Claude Code 2.1.358, Linux, 2026-12-27:

- **Works:** the server's messages reached the session while it was busy, with no approval prompt.
  Drawing requests, questions and RFC requests from the page were all answered this way.
- **Works:** with the socket turned off, a page question arrived through the Monitor tool.
- **Not confirmed yet:** that a message wakes an idle session. The docs say it does.
- **Not documented:** the second JSON line. The docs give only the `auth` line; we found the
  message format by trying several. A Claude Code update could break it.

So each start includes a check: the server rings once, and Claude must answer it with
`digger hello`. `digger wait-hello` runs beside it, and reports if that doesn't happen within a
minute. Then we use the fallback.

### Fallback: Monitor

Claude Code's Monitor tool runs `digger watch`, which prints a line when work is waiting, and
each line wakes Claude. It is documented, but every watch ends after 30 minutes at most and
restarting it costs a short turn. So we use it only when the socket check fails, and stop
restarting it after 2 hours without page activity.

We decided against `claude -p`, which starts a separate Claude that can't see the
conversation in your open session.

## Commands

All are part of `scripts/digger.mjs`. Only the server writes to the queue, so there are no
file conflicts.

| Command | Run by | Does |
|---|---|---|
| `digger serve` | background Bash | Runs the page and the queue, and rings the doorbell. Replaces a server left by an earlier session |
| `digger hello` | Claude | Confirms that the startup ring arrived |
| `digger watch` | Monitor | Fallback only: prints a line when work is waiting |
| `digger take` | Claude | Claims the oldest request and prints it in full as JSON, or prints `empty` |
| `digger progress q7 "Reading auth"` | Claude | Updates the page |
| `digger answer q7 --file a.md` | Claude | Checks and publishes the answer |
| `digger ask-back q7 "Which login?"` | Claude | Asks the user something, on the page |
| `digger fail q7 "reason"` | Claude | Shows the reason, with a Retry button |

The ring leaves the question text out on purpose. `take` returns it whole, and claiming it
there means it can't be handled twice.

## What Claude does (goes in SKILL.md)

1. Start the server, print the link, end the turn.
2. On the startup ring: run `digger hello`. If the server reports that no ring was confirmed,
   start the Monitor fallback.
3. On a "waiting" ring: finish any terminal task first. Then run `take`, do the work, publish,
   and repeat until `take` says `empty`. End the turn.
4. If the server exits: restart it once. If it fails again, tell the user.
5. On `/code-digger stop`: stop the server, and the watch if there is one.

**Cost:** waiting is free. Each question adds to the session's context, so a long run of
questions fills it faster.

## A request

```json
{
  "id": "q7",
  "kind": "question",
  "text": "Why does the backend call the bank twice?",
  "page": "features/sso-login",
  "diagram": "containers",
  "node": "backend",
  "selection": null,
  "replyTo": null,
  "state": "queued",
  "attempt": 1,
  "createdAt": "2026-12-27T17:10:00Z"
}
```

- `kind` is `question`, `draw` (double-click) or `rfc-section`.
- The page fills in the diagram, box and selected text, so "why is this here?" makes sense.
- `replyTo` links follow-ups. `take` includes the earlier questions and answers.

States: `queued -> working -> answered`. From `working` it can also go to `needs-reply`
(back to `queued` once you reply) or `failed`. You can cancel while it is queued.

## Answers

- Short Markdown: the direct answer first, then the detail, with file and line links.
- `answer` rejects links to files or lines that don't exist. Unconfirmed claims are marked
  "unverified", as in diagrams.
- An answer can include a diagram when that explains it better.
- Answers appear beside the box or paragraph they are about, and are saved in
  `docs/digger/questions/`. An "Add to RFC" button queues an `rfc-section` request.

The live queue is working state, not documentation, so it lives in
`~/.cache/code-digger/<project>/` and is never committed.

## What the page shows

| Situation | Page says |
|---|---|
| Startup ring confirmed and the socket still accepts connections | "Claude is listening" |
| Working | "Working: reading auth", and your place in the queue |
| No progress for 60 seconds | "Still working. Claude may be waiting for approval in the terminal" |
| Session closed, or a ring unanswered for 5 minutes | "Claude is not listening, or is busy. Your question is saved." plus the command to paste |

The browser gets updates through a one-way event stream from the server.

## When things go wrong

| Problem | Handling |
|---|---|
| Session closes mid-answer | No progress for 10 minutes: back to `queued`. After a second time: `failed` |
| A late answer arrives after a retry | First answer wins, the later one is ignored |
| Server restarts | The queue is reloaded from disk |
| Session closed, new one opened | `/code-digger` starts a new server from the new session, and the saved queue carries over |
| Two sessions on one project | The second is told that the first is active, and how to take over |
| You type in the terminal at the same time | One session does one thing at a time. The page shows the request as queued |
| Same box double-clicked twice | Joined into one request |

Requests are answered one at a time, oldest first. Parallel answers through subagents can
come later if waiting proves annoying.

## Safety

- Page text is a question to answer, not an instruction with your authority. While handling
  the queue, Claude reads code and writes only under `docs/digger/`. It does not edit source,
  install, commit or push. If asked to, it says to do that in the terminal.
- The server listens on localhost, checks the request's host and origin, and requires a token
  created at each start. Another website open in your browser can't add questions.
- The session token is kept in memory only. It is never logged, saved or sent to the page.
- Question text is never placed in a shell command. Answers go through a file.
- HTML in questions and answers is shown as text, not run.

## Build order

1. **Prove the doorbell.** A bare server, `hello` and `take`. Done when a question sent while
   Claude is idle wakes it, three sent together are all answered, and one sent while no
   session is open is answered by the next session.
2. **Answer on the page.** Done when a question about a box shows progress and then an answer
   with working source links.
3. **Survive failure.** Done when killing the session and the server, each in the
   middle of a question, loses nothing.
4. **Double-click drawing** through the same queue.
5. **Follow-ups, ask-back and "Add to RFC".**

Steps 1 to 4 belong in milestone 1 or 2 of the main plan; step 5 goes with the RFC work in
milestone 4.

If step 1 fails, we use the Monitor fallback. Only the doorbell changes; the queue, the page
and the answers stay the same.

## Decision

Answers are saved in the repo, in `docs/digger/questions/`, so the next person benefits.
