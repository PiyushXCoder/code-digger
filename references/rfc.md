# Feature pages and RFCs

The user should never face a blank RFC. You do the reading and the first draft. They decide.

## Feature page

For `feature "add SSO login"`:

1. Pick a short id such as `sso-login`. Everything goes in `docs/digger/features/sso-login/`.
2. Find only the code this feature touches. Start from the closest thing the app does today and
   follow it: entry point, main logic, storage, outside calls, tests.
3. Write `index.md`, starting with the title and commit (see SKILL.md):
   - **What it is**: the feature in two or three sentences, in the user's terms.
   - **How it works today**: the current flow, with links. One diagram, usually a `sequence` or
     `c4-component`, saved in this feature's `diagrams/` folder.
   - **What will probably change**: a table of files, each linked, with the reason.
   - **Open questions**: only what the code can't answer. Say why each one matters.
4. Run `check --sources`, fix what doesn't match, give the link, and ask the two or three questions that matter most.

## RFC, one section at a time

Sections, in order: Problem, How it works today, Proposal, What changes, Failure cases,
Alternatives, Rollout, Open questions. Only **Problem** and **Proposal** are required. Skip a
section when there is nothing real to say.

1. Read `rfc.md` again first, if it exists. The user may have edited it. Their words win.
2. If something you need can't be found in the code, ask, at most three questions at a time. Use
   `ask-back` for a request from the page. Never invent an answer.
3. Draft one section in a temporary file, without its `##` heading, then:

   `node DIG rfc-section <feature> --section "Problem" --file <file> --title "SSO login"`

   This adds that section in the right place and leaves everything else exactly as it was.
4. Stop. Wait for the user to edit it, accept it or ask for the next one.

To change a section that exists, read it, keep the user's edits, and add `--replace`. "Add this
answer to a section" works the same way: merge the answer into the text there.

## Writing

- Follow "Writing for the reader" in SKILL.md. A reviewer who has never seen this code should
  follow it. Short sentences and plain words.
- **Problem**: who is affected, what happens now, and why it matters. No solution yet.
- **Proposal**: what will happen, then a diagram with the new, changed and removed parts marked.
- **What changes**: files, data, APIs and settings, linked.
- **Failure cases**: what can fail, what the user sees, and how it recovers.
- **Alternatives**: the real ones, each with the reason it lost.
- **Rollout**: order, migration, how to turn it off, how to tell that it works.
- Mark guesses as unverified. Never invent numbers, dates or decisions.
