# Code Digger

A Claude Code skill for starting a feature in a big codebase. Claude reads the code, draws a few
plain diagrams on a local page that looks like an encyclopedia article, answers questions you
ask on the page, and helps you write the RFC one section at a time.

## Install

Needs Node 22 or later. There is nothing to `npm install`. From this folder:

```
ln -s "$(pwd)" ~/.claude/skills/code-digger
```

Then start a new Claude Code session in your project.

## Use

| Type | Get |
|---|---|
| `/code-digger` | An overview of the app. Double-click a box to see inside it |
| `/code-digger feature "add SSO login"` | The part of the app that feature touches |
| `/code-digger rfc sso-login` | The next RFC section, drafted |
| `/code-digger draw "what happens when a payment fails?"` | The one diagram that answers it |
| `/code-digger stop` | Stops the page |

Files are saved in `docs/digger/` in your project, ready to commit and review.

Keep the session open while you use the page: it answers your questions. If it is closed, they
are saved until you type `/code-digger` again.

## Develop

```
npm test                                       # queue, server, checks
PW=<playwright-core> CHROME=<chrome> npm test  # and the page, in a real browser
node scripts/digger.mjs serve --project examples/banking
```

The design is in [plan/PLAN.md](plan/PLAN.md) and [plan/QUEUE.md](plan/QUEUE.md).
