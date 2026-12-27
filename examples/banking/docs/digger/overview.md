---
title: "Internet banking"
---

# Internet banking

**Internet banking** lets customers sign in, see their accounts and send money. It is a small example app, used to test Code Digger.

{{diagram:context}}

## What it does

Customers sign in with an email and password. After that they can list their accounts and create transfers. The [routes](src:backend/src/server.js:6-10) show everything the backend offers.

Balances are not stored here. The [core banking system](src:backend/src/corebank.js:9) holds them, and internet banking asks for them each time.

## How it is built

{{diagram:containers}}

## Things to know

- A transfer is tried [three times](src:backend/src/transfers.js:5) before it is marked as failed.
- Sessions are [kept in memory](src:backend/src/signin.js:4), so restarting the backend signs everyone out.
- The transfer email is [sent without waiting](src:backend/src/transfers.js:23) for the result.

| Part | Technology | Main file |
|---|---|---|
| Web app | JavaScript | [api.js](src:web/src/api.js) |
| Backend | Node.js | [server.js](src:backend/src/server.js) |
| Database | PostgreSQL | [db.js](src:backend/src/db.js) |
