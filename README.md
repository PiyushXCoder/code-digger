<p align="center">
  <img src="images/hero.jpg" alt="Code Digger. A coloured pencil drawing: an engineer with a lantern stands above ground, files are buried all through the earth below, and one lit path leads through a door, a lock, a workshop and a library to a treasure chest.">
</p>

# How to read a giant repository

You have joined a new team. You clone the repo, open it, and there are thousands of files. Everyone
else seems to know where things are.

Nobody has read all of it. The people who look comfortable have a rough map in their head, and they
know a few roads through it very well. You can build the same thing, one piece at a time.

This page shows one way to do that, using [Qdrant](https://github.com/qdrant/qdrant) as the example.
Qdrant is a database for vectors, with about 683,000 lines of Rust in 2,344 files. The pictures come
from Code Digger, the small tool in this repo, but the method works just as well with a pencil.

1. [Know what it is for](#1-know-what-it-is-for)
2. [Get the whole map on one page](#2-get-the-whole-map-on-one-page)
3. [Zoom into one box](#3-zoom-into-one-box)
4. [Follow one request all the way](#4-follow-one-request-all-the-way)
5. [Now open the code](#5-now-open-the-code)
6. [Pick the picture that fits the question](#6-pick-the-picture-that-fits-the-question)
7. [Don't trust the map](#7-dont-trust-the-map)
8. [Change something small, then write it down](#8-change-something-small-then-write-it-down)

## Why it feels so hard

It isn't you. In [her talk on reading complex code][hermans], Felienne Hermans explains that
short-term memory holds only a handful of things at once. A new codebase hands you hundreds: names,
folders, patterns, words from a business you don't know yet. Reading more files, faster, doesn't
help when you have nowhere to put them.

She also points out that programmers spend more than half their time reading code, yet hardly anyone
is taught how. It is a skill, and it gets easier with practice.

A picture helps for a simple reason: it remembers the parts for you, so you can think about how they
fit together.

## 1. Know what it is for

Before you read any code, use the thing. Read its README, run it, and do what a user would do.

For Qdrant, that means starting the server, storing a few points and searching for them. Now you
know three words that will turn up everywhere in the code: *point*, *collection* and *search*. You
also have a question worth asking: **what happened when I stored that point?**

Keep a list of words you don't know. In a big repo, half the difficulty is vocabulary.

## 2. Get the whole map on one page

Start zoomed out. You want about ten boxes, not a hundred, and each should say what it does in one
sentence.

![Map of Qdrant. A client calls the API handlers, which pass requests to storage, then to a collection, then down through shard and segment to the building blocks.](images/map.png)

Read a map like this in three passes:

1. **The title, then the legend.** What is this a picture of? What do the colours and lines mean?
2. **The boxes.** Say what each one does, in your own words.
3. **The arrows.** Read each as a sentence: "*Storage* passes on saves and searches to *Collection*."

Without opening a file, you already know something useful. Requests enter at the top, data lives at
the bottom, and there are only a few layers between them. You also know which folder each layer is in.

Simon Brown calls diagrams like this [maps of your code][c4]. His C4 model works like an online map:
you see the country first, then zoom into the city, then the street. [His talk][brown] is a good
place to start if you want to draw your own.

## 3. Zoom into one box

You don't need to understand every box. Pick the one closest to your work and leave the others
closed. That is not laziness. It is the only way a big system fits in a small memory.

Here is the inside of *API handlers*:

![Inside the API handlers. REST, public gRPC and internal gRPC servers check a key, then use the same shared operations, which call storage.](images/zoom.png)

Look for the shape before the details. Three servers come in at the top, and they all point to one
box, *Shared operations*. That is worth remembering: if you need to change what happens when a point
is stored, look there first, not in each server.

When you zoom in, keep an eye on the edges of the box. What comes in and what goes out often tells
you more than what happens inside.

## 4. Follow one request all the way

A map shows what exists. It doesn't show what happens. For that, take one real action and follow it
from start to finish. Remember the question from step 1, about storing a point? Here is the answer:

![Saving a point, step by step. The key is checked, the handler calls a shared operation, which validates, checks limits, converts text to vectors, and updates the collection. Failures return an error.](images/request.png)

Time runs down the page. Each arrow is one part asking another to do something.

This is the most useful hour you can spend in a new repo. One path takes you through the login check,
the validation, the main logic and the storage, and shows how errors get back to the user. Most other
requests will look similar, so the second one is much quicker.

Choose something ordinary for your first path. Follow the common case first, then come back for the
failures.

## 5. Now open the code

This is the moment to read code, because now you know where to look and what you expect to find.

![The function do_upsert_points in src/common/update.rs, opened from the diagram.](images/code.png)

`do_upsert_points` is the *Shared operation* from the last picture. You can read it as a list of
steps you have already seen: validate, check limits, convert, store. The code fills in a picture you
have, instead of asking you to build one from nothing.

A few habits help here:

- **Read the names and the shape first.** Skip the function bodies until you need one.
- **Summarise as you go.** If you can't say what a function does in a sentence, that is the part to
  read again.
- **Write down values** when the logic gets tricky. Paper is a fine place to keep what your memory
  can't.
- **Read the tests.** They are small examples of how the code is meant to be used.

## 6. Pick the picture that fits the question

There is no single diagram of a system. Each kind answers one sort of question, so start with the
question.

| You are asking | Draw |
|---|---|
| What are the parts, and what is inside this one? | C4 map |
| What happens, in what order? What if it fails? | Sequence |
| What states can this order, job or transfer be in? | State |
| Where does this piece of data end up? | Data flow |
| What runs where, and what crosses the network? | Deployment |
| Which bytes go where, on disk or on the wire? | Layout |

For example, "how is a log entry stored on disk?" makes a poor flowchart but a very clear layout:

![Layout of a Qdrant write-ahead log file: a header, then the entry length, data, padding and a checksum.](images/layout.png)

If one sentence answers the question, write the sentence. You don't need a picture.

And if a picture is hard to read, it may be the picture's fault. A good one has a title, a legend, a
label on every arrow, and few enough boxes to count.

## 7. Don't trust the map

A diagram is somebody's understanding of the code, on the day they drew it. The code moves on. People
make mistakes, and so do AI tools. While building this one, we found diagrams that pointed to a real
line of code which didn't prove the claim beside it.

So check:

- **Open the line.** Does it really say that?
- **Run it.** Set a breakpoint on the path you drew and send one request. Mike Shah and Chris
  Croft-White [show this well][shah]: a debugger is not only for bugs, it is also a way to explore.
- **Ask someone.** "I think it works like this. What did I get wrong?" is a much easier question to
  answer than "how does this work?"

Finding a mistake in your map is good news. It means you just learned something.

## 8. Change something small, then write it down

Understanding becomes real when you change something. Ask for a small task on the path you already
followed: a clearer error message, a missing test, one extra field.

Then leave the path better than you found it. Save the map. Fix the doc that confused you. You will
never again see this code with fresh eyes, and the next new person will be glad you wrote it down.

For a bigger change, write a short proposal (an RFC) before the code. Say what the problem is, how it
works today and what you want to change. If you can't explain how it works today, you have found what
to read next.

## If you only remember one thing

> Map first. Then one box. Then one request. Then the code.

You will feel lost for a while. That is what learning a big system feels like, and it passes.

---

## Code Digger

This repo holds the tool that drew the pictures above. It is a skill for
[Claude Code](https://code.claude.com/docs): Claude reads your project, draws the maps on a local web
page, and answers the questions you ask there. Every box links to the code it came from, so you can
check it.

### Install

You need [Claude Code](https://code.claude.com/docs) and [Node](https://nodejs.org) 22 or later. Then
run this in your terminal:

```bash
git clone https://github.com/PiyushXCoder/code-digger ~/.claude/skills/code-digger
```

That's all. There is nothing to build.

### Use

Go to the project you want to learn and start Claude Code:

```bash
cd your-project
claude
```

Then type `/code-digger`. Claude reads the code, draws the map and gives you a link to open in your
browser.

What you can type, and the step above it helps with:

| Type | Get | Step |
|---|---|---|
| `/code-digger` | The map. Double-click a box to see inside it | 2, 3 |
| `/code-digger draw "what happens when a point is stored?"` | One diagram that answers the question | 4, 6 |
| `/code-digger feature "add SSO login"` | The part of the app that feature touches | 8 |
| `/code-digger rfc sso-login` | The next section of the proposal, drafted | 8 |
| `/code-digger stop` | Stops the page | |

On the page, hover over a box for details, click it to keep them open, and follow the links to the
code. Zoom with Ctrl + scroll and drag to move around. Select any text or box to ask about it.

Keep the Claude Code session open while you use the page, because that session answers your questions.
The page runs only on your computer, but Claude Code sends the code it reads to its model, as usual.
Everything is saved in `docs/digger/` in your project, so you can correct it and share it.

Try to predict the answer before you ask for a diagram. You will remember far more.

To update, run `git -C ~/.claude/skills/code-digger pull`. To uninstall, delete that folder.

### Work on it

```
npm test                                       # queue, server, checks
PW=<playwright-core> CHROME=<chrome> npm test  # and the page, in a real browser
node scripts/digger.mjs serve --project examples/banking
```

The design is in [plan/PLAN.md](plan/PLAN.md) and [plan/QUEUE.md](plan/QUEUE.md).

### Licence

[MIT](LICENSE). The three libraries in [web/vendor](web/vendor) keep their own licences: elkjs is
EPL-2.0, highlight.js is BSD-3-Clause and marked is MIT. The product
logos there are CC0, and remain trademarks of their owners.

## Watch and read

- [Visualising software architecture with the C4 model][brown], Simon Brown. How to draw maps that
  other people can read. The ideas are also [written up on his site][c4].
- [How to Read Complex Code?][hermans], Felienne Hermans. Why code is confusing, and what to do about
  each kind of confusion.
- [Understanding Large and Unfamiliar Codebases][shah], Mike Shah and Chris Croft-White. Search,
  debuggers and other tools, shown on a real open source game.
- [My Favorite Way to Learn a New Codebase][knight], ForrestKnight. A relaxed walk through
  Excalidraw. Partly sponsored by an AI coding tool.

The Qdrant pictures show the code [as it was in December 2026][commit], except the log file layout,
which was drawn from a slightly older version. They are a learning example, not official Qdrant
documentation.

[brown]: https://www.youtube.com/watch?v=x2-rSnhpw0g
[c4]: https://c4model.com/introduction
[hermans]: https://www.youtube.com/watch?v=az-MX_M11lg
[shah]: https://www.youtube.com/watch?v=qmte-ZrzBKU
[knight]: https://www.youtube.com/watch?v=jqHXJ3O7WGw
[commit]: https://github.com/qdrant/qdrant/tree/59dc45d1027ff33546093a6448b28a53d719544b
