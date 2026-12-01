<div align="center">
  <h1>Botyard</h1>
  <p><strong>A self-hosted PaaS for Telegram and Discord bots.</strong></p>
  <p>Deploy from a ZIP archive or GitHub repository, run bots in isolated Docker containers, and manage them from one dashboard.</p>
  <p>
    <img src="https://img.shields.io/badge/Node.js-18%2B-339933?logo=nodedotjs&logoColor=white" alt="Node.js 18+" />
    <img src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black" alt="React 19" />
    <img src="https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white" alt="Express 5" />
    <img src="https://img.shields.io/badge/Docker-powered-2496ED?logo=docker&logoColor=white" alt="Docker" />
    <img src="https://img.shields.io/badge/Redis-BullMQ-DC382D?logo=redis&logoColor=white" alt="Redis and BullMQ" />
    <img src="https://img.shields.io/badge/PostgreSQL-database-4169E1?logo=postgresql&logoColor=white" alt="PostgreSQL" />
  </p>
</div>
---
 
## Contents
 
- [Overview](#overview)
- [Features](#features)
- [Demo](#demo)
- [Screenshots](#screenshots)
- [Architecture](#architecture)
- [Tech stack](#tech-stack)
- [Running locally](#running-locally)
- [Preparing a bot for deployment](#preparing-a-bot-for-deployment)
- [Future work](#future-work)
## Overview
 
Botyard is a self-hosted platform for deploying and managing Telegram and Discord bots. Upload a ZIP archive or provide a public GitHub repository URL. Botyard detects the project's runtime, builds it, and runs it inside a Docker container. You can manage your bots and view their deployment and runtime logs from the dashboard.
 
## Features
 
- **ZIP and GitHub deployments** — deploy from an uploaded archive or a public repository.
- **Node.js and Python support** — detect the runtime and install project dependencies.
- **Isolated execution** — run each bot in its own Docker container with resource and privilege restrictions.
- **Deployment queue** — process deployments asynchronously using Redis and BullMQ.
- **Health-checked redeploys** — start the new container, check that it stays up, and restart the previous version automatically if it fails.
- **Environment variables** — pass bot tokens and other settings at deploy time; reserved system variables cannot be overridden.
- **Bot controls** — start, stop, and restart bots from the dashboard.
- **Live logs** — build output is saved per deployment, and runtime logs stream to the dashboard over Server-Sent Events.
- **Deployment history** — view deployment versions and their statuses.
## Demo
 
### Deployment walkthrough
 
https://github.com/user-attachments/assets/a40d2b65-1e88-45fb-b774-bc160f0fd532
 
### Deploying two bots simultaneously from separate accounts
 
https://github.com/user-attachments/assets/34bb5d75-0887-43a6-8517-438375883464
 
## Screenshots
 
<table>
  <tr>
    <td align="center" width="50%">
      <img src="./assets/main.png" alt="Botyard main interface" width="100%" />
      <br /><sub><strong>Main interface</strong></sub>
    </td>
    <td align="center" width="50%">
      <img src="./assets/dashboard.png" alt="Botyard dashboard" width="100%" />
      <br /><sub><strong>Dashboard</strong></sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="./assets/deployment.png" alt="Botyard deployment interface" width="100%" />
      <br /><sub><strong>Deployment</strong></sub>
    </td>
    <td align="center" width="50%">
      <img src="./assets/logs.png" alt="Botyard runtime logs" width="100%" />
      <br /><sub><strong>Runtime logs</strong></sub>
    </td>
  </tr>
</table>

## Architecture
 
1. Submit a bot as a ZIP file or a public GitHub repository. The API validates the source, records a `queued` deployment in PostgreSQL, and returns immediately.
2. The deployment is added to a Redis-backed BullMQ queue.
3. A worker picks up the job, detects the runtime, and installs dependencies in a resource-limited build container.
4. The bot starts in a new container with memory, CPU, and process limits and all Linux capabilities dropped.
5. Botyard health-checks the new container. If it is healthy, the previous container is removed; if not, the previous container is restarted.
6. The worker records the result in PostgreSQL, and the dashboard shows deployment status, runtime logs, and bot controls.
## Tech stack
 
| Layer | Technologies |
|---|---|
| Frontend | React, Vite |
| Backend | Node.js, Express |
| Database | PostgreSQL |
| Job queue | Redis, BullMQ |
| Containerization | Docker, Dockerode |
 
## Running locally
 
**Prerequisites:** Node.js 18+, PostgreSQL, Redis 7+, Docker, and Git.
 
```bash
npm install
cp .env.example .env        # then set DATABASE_URL and JWT_SECRET
docker run -d --name botyard-redis -p 6379:6379 redis:7-alpine
npm start                   # API on http://localhost:3000
npm run dev                 # frontend on http://localhost:5173 (separate terminal)
```
 
The database schema in `db/schema.sql` is applied automatically when the server starts. For a production build, run `npm run build` and then `npm start`; Express serves the built frontend from `dist/`.
 
## Preparing a bot for deployment
 
Your ZIP archive or GitHub repository must contain these files at its root:
 
| File | Purpose |
|---|---|
| `Worker` | Required. Can set the entrypoint (see below). |
| `runtime.txt` | Required. Selects the runtime version. |
| `requirements.txt` **or** `package.json` | Exactly one. Decides whether the bot runs on Python or Node.js. |
 
Deployments missing any of these are rejected before the build starts. ZIP uploads are limited to 20 MB; a single top-level folder inside the ZIP is fine.
 
### Runtime version
 
| Runtime | `runtime.txt` example | Docker base image | Default |
|---|---|---|---|
| Python | `Python 3.11` | `python:3.11-slim` | 3.11 |
| Node.js | `v20` | `node:20-alpine` | 18 |
 
The default is used when `runtime.txt` does not start with `Python` or `v`, so write it exactly as shown.
 
### Entrypoint
 
Add an `entrypoint:` line to the `Worker` file:
 
```text
entrypoint: bot.py
```
 
For a Node.js bot, use the relevant JavaScript file instead:
 
```text
entrypoint: index.js
```
 
If the line is missing, Botyard looks for `main.py`, `app.py`, or `bot.py` for Python, and uses the `main` field of `package.json` (or `index.js`) for Node.js.
 
### Environment variables
 
Pass your bot token and other settings as environment variables when you deploy. Botyard also sets `PORT` and `USER_ID`, and blocks names such as `PATH`, `LD_PRELOAD`, and `NODE_OPTIONS` that could change how the runtime behaves.
 
 
## Future work
 
- **Improved UI/UX** — refine the dashboard and make deployment and bot management workflows smoother.
- **Mini CI/CD pipeline** — automate builds and deployments when a bot project is updated.
- **API and web hosting support** — extend Botyard beyond bots to support hosting APIs and web applications.
---
 
<div align="center">
  <sub>Built to make deploying and managing bots simpler.</sub>
</div>
 
