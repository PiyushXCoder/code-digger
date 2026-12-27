# Code Digger: plan

A reusable Claude skill for starting a feature in a big codebase. Claude reads the
code and draws a few plain, accurate diagrams on a local web page. You write the RFC
next to them, one section at a time.

Status: built. How to use it is in the [README](../README.md). Open work is in `git bug`.

## Principles

1. **A diagram must answer a question.** If we can't name the question, we don't draw it.
2. **Only what you need.** For a feature, map the part of the app it touches.
3. **Drawn from code.** Every box links to the file and line it came from. Anything Claude
   inferred and could not confirm is marked "unverified".
4. **Plain look.** Like a Wikipedia article with old-school figures.

## How you would use it

| You say | You get |
|---|---|
| `/code-digger` | Overview of the whole app: a short article and a C4 system context diagram |
| `/code-digger feature "add SSO login"` | A feature page: the parts it touches, how they work today, open questions |
| `/code-digger rfc sso-login` | An RFC, drafted section by section on that page |
| `/code-digger draw "what happens when a payment fails?"` | One diagram, of the type that fits the question |

Each command starts the local server if needed and prints the link.

## Which diagram for which question

| Question | Diagram | Renderer |
|---|---|---|
| What talks to what, and at what boundary? | C4 | graph |
| Where do pods, volumes, proxies and egress sit? | Deployment / network | graph |
| How do states change, and under what rules? | State machine / dataflow | graph |
| What happens in order, including retries and failures? | Sequence | sequence |
| How are bytes, pages or records laid out? | Memory / disk / wire layout | layout |

That is three renderers for five families of diagram.

## How it works

```
Claude reads code -> writes JSON + Markdown files -> server -> browser draws SVG
        ^                                              |
        +------ "draw the level below this box" -------+
```

- **Claude writes data, not pictures.** A diagram is a small JSON file (nodes, edges,
  descriptions, source links). Our code draws it, so every diagram looks the same.
- **Server:** one small Node script, no `npm install`. It listens on localhost only,
  rejects requests from other origins, and refreshes the page when a file changes.
- **Drawing:** our own SVG. `elkjs` computes positions for the graph renderer because it
  handles nested boundaries. `marked` renders Markdown. Both ship inside the skill, so it
  works offline.
- **No Mermaid for C4 charts.** This is a firm rule: C4 is always drawn by our own SVG
  renderer, because Mermaid can't give us the tooltips, drill-down and look we want. The
  other diagram types use our own renderers too, so Mermaid is not a dependency.

### Example diagram file

```json
{
  "id": "containers",
  "type": "c4-container",
  "title": "Internet Banking: containers",
  "description": "The running parts of the system and how they call each other.",
  "question": "What talks to what inside the banking system?",
  "commit": "a1b2c3d",
  "nodes": [
    {
      "id": "backend",
      "kind": "container",
      "label": "Backend",
      "tech": "Java, Spring",
      "description": "Handles sign-in and transfers.",
      "source": ["backend/src/App.java:12"],
      "child": "backend-components"
    },
    {
      "id": "db",
      "kind": "database",
      "label": "Database",
      "tech": "PostgreSQL",
      "description": "Stores users and transfers.",
      "source": ["docker-compose.yml:20"]
    }
  ],
  "edges": [
    {
      "from": "backend",
      "to": "db",
      "label": "Reads and writes",
      "tech": "SQL",
      "source": ["backend/src/Db.java:8"]
    }
  ]
}
```

`check --sources` prints each claim beside the code line it cites. A link can exist and still be
wrong, and reading that list is how such mistakes were caught in the trial.

`check` rejects a diagram with no title, description or question, with unlabelled nodes or
edges, or with a source link to a missing file or line. The legend is generated from the
kinds used, so it can't be forgotten or go out of date.

### Double-click to go one level deeper

C4 levels are Context, Containers, Components, Code. Only Context is drawn up front.

1. Double-click a box. If its lower level exists, it opens at once.
2. If not, the page shows "Drawing..." and the server saves a request.
3. Claude, waiting in the open session, picks it up, reads only that part of the code and
   writes the file. The page then draws it.
4. If no session is waiting, the page shows the exact command to paste into Claude.

A breadcrumb (`Banking > Backend > Transfers`) leads back up. Boxes that can open have a
small `+`. Code level is drawn only when asked for, because it goes out of date fastest.

**Main risk:** step 3. The server wakes your open session through Claude Code's messaging
socket, with the Monitor tool as the fallback. We test this first, in milestone 1. If neither
is reliable, step 4 becomes the normal route. The same queue carries questions typed on the
page. Details: [QUEUE.md](QUEUE.md).

## Look and behaviour

**Page:** white background, serif headings, sans-serif body, blue links, contents list on
the left, thin grey rules. Figures sit in a thin border with a numbered caption.

**Charts**

- Flat pale fills with a darker 1px border of the same colour. No gradients, shadows, glow
  or entrance animation.
- Colour means kind: person green, our system blue, external system red or orange,
  boundary dashed grey. Shape differs too (databases are cylinders), so colour is never
  the only signal.
- Solid lines for synchronous calls, dashed for asynchronous. Every line has a label.
- Every chart has a title, description, labels and legend.
- About 12 boxes at most. Beyond that, group them or move them down a level.

**Interaction**

- Hover: the box and its connections stay strong, the rest fades. A plain bordered tooltip
  shows name, kind, technology, what it does, connections, and source file and line.
- Click pins the tooltip so its links can be used.
- Zoom with buttons or Ctrl + scroll, so normal scrolling still moves the page. Drag to
  pan. Buttons for fit, full screen and SVG download.
- Keyboard: Tab between boxes, Enter to open, Esc to go up.

## RFC on demand

A blank RFC is the hard part, so you never start with one.

1. You describe the feature in a sentence or two.
2. Claude maps the affected area and shows how it works today.
3. Claude asks only what the code can't answer, a few questions at a time.
4. Claude drafts one section. You edit or accept it, then ask for the next.

Sections: Problem, How it works today, Proposal, What changes, Failure cases,
Alternatives, Rollout, Open questions. Only Problem and Proposal are required.

Proposal diagrams reuse the "today" diagram with boxes tagged **new**, **changed** or
**removed**. The RFC is plain Markdown, so you can edit it in any editor, and it includes a
diagram with `{{diagram:containers}}`.

## Files

```
code-digger/                  this repo, the skill
  SKILL.md                    when to use it and the workflow
  references/                 diagram choice, JSON format, RFC guide
  scripts/digger.mjs          serve, check, wait
  web/                        page, styles, three renderers, vendored libraries
  examples/banking/           sample data, used for testing

your-app/docs/digger/         what the skill writes
  overview.md
  diagrams/*.json
  questions/*.md
  features/sso-login/rfc.md
  features/sso-login/diagrams/*.json
```

Each diagram records its commit. If its source files have changed since, the page says
"may be out of date" and offers a redraw command.

## Milestones

| # | Build | Done when |
|---|---|---|
| 1 | Server, page, C4 graph renderer, and the double-click request loop | The banking example goes from Context to Components, and one missing level is drawn live by Claude |
| 2 | Tooltip, zoom, pan, legend, keyboard, `check` | Every behaviour above works in a browser, and `check` rejects a set of bad files |
| 3 | `SKILL.md` and the overview workflow | On a real repo, you confirm the diagram is correct and useful |
| 4 | Feature pages and RFC | You write one real RFC with it |
| 5 | Sequence, state, deployment and layout diagrams | Each has an example that answers its question |

Milestone 3 is the real test. If the overview doesn't help you on a codebase you know, we
fix that before adding more diagram types.

## Not in the first version

Drag-to-edit diagrams, hosting or accounts, comments, dark mode, PDF export.

## Decisions

1. **Output lives in `docs/digger/`** in the app's repo, so the team can review it.
2. **Node is the only requirement.**
3. **The trial repo is still open.** A test run on a clone of Qdrant worked, but the real test is
   a big repo you know well enough to spot mistakes.
