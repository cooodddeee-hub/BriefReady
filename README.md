# BriefReady

**Turn Unclear Requests Into Clear Project Plans.**

BriefReady is a hackathon MVP built by **Team S8UL** that transforms vague client project requests into structured, evidence-backed project briefs.

## Architecture

BriefReady is structured as an npm workspaces monorepo with strict separation between frontend, backend, and shared contracts:

```text
briefready/
├── client/   # React + Vite + TypeScript + Tailwind CSS frontend
├── server/   # Node.js + Express + TypeScript backend API
└── shared/   # Shared TypeScript types and Zod validation schemas
```

- **Frontend (`client/`)**: React + Vite workspace communicating with the backend via `/api/*` (or `VITE_API_BASE_URL`). Holds no API secrets.
- **Backend (`server/`)**: Express API encapsulating Cloudflare Workers AI integration, deterministic evidence verification, coverage checking, clarification question generation, editable Project Brief grounding, Unicode PDF export (`pdfkit` + bundled SIL OFL Noto Sans fonts), DOCX export (`docx`), and per-IP rate limiting.
- **Shared (`shared/`)**: Defines Zod schemas and inferred TypeScript types shared across `client` and `server`.

## Prerequisites

- **Node.js** >= 20
- **npm** >= 10

## Getting Started

1. **Install dependencies**

   ```bash
   npm install
   ```

2. **Configure environment variables**

   Copy the example files and fill in your local values as needed:

   ```bash
   cp server/.env.example server/.env
   cp client/.env.example client/.env
   ```

   > **Security note:** Keep all Cloudflare Workers AI credentials and secret tokens strictly inside `server/.env` (never in `client/.env` or committed to Git).

   For a single-instance production deployment behind one trusted reverse proxy (e.g., Render, Fly.io, Nginx, Cloudflare Tunnel), configure:
   - `NODE_ENV=production`
   - `CLIENT_ORIGIN=https://<your-frontend-origin>` (and matching `VITE_API_BASE_URL=https://<your-api-origin>` if frontend and backend are hosted on separate origins; leave `VITE_API_BASE_URL` empty when served behind a same-origin `/api` proxy).
   - `TRUST_PROXY_HOPS=1` so Express resolves `req.ip` from the single trusted proxy hop for per-IP rate limiting (avoid unrestricted `trust proxy: true` unless behind multiple verified hops).
   - Note: Rate limiting (`60 req / 60s` per IP on AI and export endpoints; `/api/health` exempt) uses in-memory storage and is intended for single-instance deployments.

3. **Run locally in development**

   Start the shared watcher, Express backend (`http://localhost:3001`), and Vite frontend (`http://localhost:5173`) together:

   ```bash
   npm run dev
   ```

   Or run them individually in separate terminals:

   ```bash
   npm run dev:server
   npm run dev:client
   ```

4. **Verify the backend health endpoint**

   ```bash
   curl http://localhost:3001/api/health
   ```

## Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Build `shared` and run `shared`, `server`, and `client` in watch/dev mode |
| `npm run dev:server` | Build `shared` and start only the Express backend in watch mode |
| `npm run dev:client` | Build `shared` and start only the Vite frontend dev server |
| `npm run typecheck` | Run TypeScript type checks across `shared`, `server`, and `client` |
| `npm run build` | Build `shared`, `server`, and `client` for production |
| `npm run build:server` | Build `shared` and `server` (including copied font assets in `server/dist/assets/fonts`) |
| `npm run build:client` | Build `shared` and `client` (`client/dist`) |
| `npm run start:server` | Start the compiled Express API server (`server/dist/index.js`) |
| `npm test` | Build `shared` and run automated test suites for both `server` and `client` |

## Deployment Structure

- **Frontend (Vercel)**: Monorepo root `.` configured via [`vercel.json`](./vercel.json) (`installCommand: "npm ci"`, `buildCommand: "npm run build:client"`, `outputDirectory: "client/dist"`). Set `VITE_API_BASE_URL` to your deployed Render API URL.
- **Backend (Render)**: Node Web Service at monorepo root `.` with Build Command `npm ci && npm run build:server`, Start Command `npm run start:server`, and Health Check Path `/api/health`. Set `NODE_ENV=production`, `CLIENT_ORIGIN`, `TRUST_PROXY_HOPS=1`, `CLOUDFLARE_ACCOUNT_ID`, and `CLOUDFLARE_API_TOKEN`.

## API Endpoints

### `GET /api/health`

Returns service health status and uptime metadata.

### `POST /api/ai/test`

Smoke-test endpoint verifying Cloudflare Workers AI JSON Mode connectivity.

### `POST /api/analyze`

Converts an informal client project request into structured, evidence-backed requirement classifications (`confirmed`, `unclear`, `missing`).

- **Request body** (`1` to `10,000` characters after trimming):

  ```json
  {
    "request": "I want to build a modern website for my restaurant. Keep it simple and make it ready ASAP."
  }
  ```

- **Evidence verification behavior**:
  - Every `confirmed` and `unclear` requirement must include a verbatim `evidence` quote verified on the backend via `originalRequest.includes(evidence)`.
  - Items with missing or non-matching quotes are excluded from `confirmed` and `unclear`, placed in `needsReview` (`verified: false`, `verificationIssue: "missing_evidence" | "quote_not_found"`), and never assigned fabricated quotes.
  - Every `missing` requirement has `evidence: null`.
  - The `verification` summary (`verifiedCount`, `unverifiedCount`, `requiresHumanReview`) indicates whether human review is needed.

### `POST /api/questions`

Generates prioritized client clarification questions from unclear, missing, flagged, and uncovered items while avoiding redundant questions about already-confirmed requirements.

### `POST /api/brief`

Generates a structured, editable Project Brief grounded in verified analysis items (`[CONFIRMED]`, `[PROPOSED]`, `[TO BE CONFIRMED]`).

### `POST /api/brief/pdf` & `POST /api/brief/docx`

Validates the current edited `ProjectBrief` payload and returns a formatted, downloadable multi-page `.pdf` (`application/pdf`) or `.docx` (`application/vnd.openxmlformats-officedocument.wordprocessingml.document`) document with `Cache-Control: no-store`.
