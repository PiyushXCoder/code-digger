# Diagrams

## Pick one by the question

| Question | `type` |
|---|---|
| What talks to what, and at what boundary? | `c4-context`, `c4-container`, `c4-component`, `c4-code` |
| What happens in order, including retries and failures? | `sequence` |
| How do states change, and under what rules? | `state` |
| Where does data go, and where is it stored? | `dataflow` |
| Where do pods, volumes, proxies and egress sit? | `deployment` |
| How are bytes, pages or records laid out? | `layout` |

Two that are easy to mix up: "what does it depend on?" is `c4-container`, and "what is inside it?" is
`c4-component`, which also shows its neighbours. Use `layout` only when the code itself defines the
positions of bytes or fields.

If you can't write the question down, don't draw it. If one sentence answers it ("which port
does it use?"), write the sentence. Never use Mermaid or another drawing tool.

## Rules

- One file per diagram: `docs/digger/diagrams/<id>.json`, or
  `docs/digger/features/<feature>/diagrams/<id>.json` for a feature's own. `id` is the file name.
- Every diagram has a `title`, `description` and `question`. Every box and line has a `label`.
  The legend is made for you.
- Every box and line needs `source`: a list of `"path/file.ext:line"` or `"path:10-20"`. Open the
  line and make sure it shows what you claim. If you can't confirm it, set `"unverified": true`.
  You can give both, when a line hints at something but doesn't prove it.
- Add `"commit"` from `git rev-parse --short=10 HEAD`, so the page can say when it is out of date.
  Leave it out if there is no git repo.
- Aim for 9 boxes or fewer. 12 is the limit, and 3 or 4 is fine if that is the truth. Group small things, or leave them for the level below.
- Labels say what happens: "Reads and writes orders", not "uses". Descriptions are one short
  sentence.
- Run `node DIG check --sources <file>`. Fix every error, then read the list it prints: each claim
  beside the line it cites. `check` can't tell that a line exists but shows something else. You can.

## C4, deployment, state and dataflow

```json
{
  "id": "containers",
  "type": "c4-container",
  "title": "Internet banking: containers",
  "description": "The parts that run separately, and how they call each other.",
  "question": "What runs, and what does each part call?",
  "commit": "a1b2c3d4e5",
  "nodes": [
    { "id": "bank", "kind": "boundary", "label": "Internet banking" },
    { "id": "backend", "kind": "container", "label": "Backend", "tech": "Node.js", "parent": "bank",
      "description": "Handles sign-in and transfers.", "source": ["backend/src/server.js:6"] },
    { "id": "email", "kind": "external", "label": "Email service",
      "description": "Delivers emails.", "source": ["backend/src/email.js:1"] }
  ],
  "edges": [
    { "from": "backend", "to": "email", "label": "Sends emails", "tech": "HTTPS", "async": true,
      "source": ["backend/src/email.js:4"] }
  ]
}
```

| Type | Kinds of box |
|---|---|
| `c4-context`, `c4-container`, `c4-component` | `person`, `system`, `external`, `container`, `component`, `database`, `queue`, `boundary` |
| `c4-code` | `class`, `interface`, `function`, `database`, `external`, `component`, `boundary` |
| `deployment` | `cluster`, `network` (both hold other boxes), `pod`, `proxy`, `volume`, `egress`, `database`, `queue`, `external`, `person` |
| `state` | `start`, `state`, `end`, `boundary` |
| `dataflow` | `process`, `store`, `external`, `person`, `queue`, `boundary` |

- `tech` is what a box runs on or is made with. When that is a real product, write its usual name first: "Amazon SQS",
  "PostgreSQL 17", "Kafka". The page then shows its small logo. There is nothing else to set, and boxes that name no
  product stay plain. Keep the box's `label` for the job it does: "Orders queue", not "Amazon SQS".
- `parent` puts a box inside a `boundary`, `cluster` or `network`.
- `boundary`, `person`, `start` and `end` need no source. Everything else does.
- `async: true` draws a dashed line: the caller does not wait.
- `members` lists fields and methods on a `class`, `interface` or `function`.
- In a state machine, the line's label is the event or rule that causes the change.

### C4 levels

| Level | Shows | Double-click opens |
|---|---|---|
| Context | our system as one box, its users and outside systems | containers |
| Container | what runs separately: apps, services, databases | components |
| Component | modules inside one container | code |
| Code | the few classes or functions that matter | nothing |

When drawing a level below, put the opened box around its parts as a `boundary`, and keep the
neighbours it talks to outside. Don't set `child` yourself: `answer --diagram` does it.

## Sequence

Has the same `id`, `type`, `title`, `description`, `question` and `commit`, then:

```json
{
  "participants": [
    { "id": "api", "kind": "container", "label": "Backend", "description": "...", "source": ["..."] },
    { "id": "core", "kind": "external", "label": "Core bank", "description": "...", "source": ["..."] }
  ],
  "steps": [
    { "block": "retry", "label": "Up to 3 tries", "steps": [
      { "from": "api", "to": "core", "label": "Move money", "source": ["..."] },
      { "block": "alt", "label": "it accepts",
        "steps": [ { "from": "core", "to": "api", "label": "Reference", "kind": "reply" } ],
        "else": [ { "label": "it fails",
          "steps": [ { "from": "core", "to": "api", "label": "Error", "kind": "reply" } ] } ] } ] },
    { "block": "failure", "label": "every try fails", "steps": [
      { "from": "api", "to": "api", "label": "Mark as failed", "source": ["..."] } ] }
  ]
}
```

- `kind` of a step: `call` (default), `reply` or `async`. Replies need no source,
  but can have one.
- `alt` is for outcomes that carry on (`else` is optional). `failure` is for giving up. When a try
  succeeds, say in the label that it stops the retry.
- `block`: `retry`, `alt` or `failure`. Always look for the failure path: what is retried, how
  often, and what the user sees when it gives up. Aim for 25 steps or fewer.

## Layout

```json
{
  "unit": "bits",
  "rowSize": 32,
  "fields": [
    { "id": "len", "kind": "length", "label": "Length", "size": 16, "offset": 0, "description": "...", "source": ["..."] },
    { "id": "pad", "kind": "reserved", "label": "Reserved", "size": 16, "description": "...", "source": ["..."] },
    { "id": "body", "kind": "data", "label": "Body", "size": null, "sizeLabel": "Length bytes", "description": "...", "source": ["..."] }
  ]
}
```

- `unit` is `bits` or `bytes`. `rowSize` is how many fit in a row.
- Kinds: `header`, `length`, `pointer`, `flags`, `checksum`, `data`, `reserved`.
- `size: null` with a `sizeLabel` means variable length.
- Set `offset` where the code states it, and `totalSize` if it is fixed. `check` then finds gaps
  and overlaps. A gap needs a `reserved` field.

## Proposals

To show a planned change, copy today's diagram into the feature's `diagrams/` folder and give
boxes and lines `"status": "new"`, `"changed"` or `"removed"`. New parts have no code yet, so
set `"unverified": true` on them.
