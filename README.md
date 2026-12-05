# BriefReady

**Turn Unclear Requests Into Clear Project Plans.**

[![Event](https://img.shields.io/badge/Hackathon-CodeAstra_India_2026-7657F6)](#acknowledgements-and-ai-disclosure)
[![Team](https://img.shields.io/badge/Team-S8UL-27C6D9)](#team-contributions)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D20.0.0-339933)](#prerequisites)
[![React](https://img.shields.io/badge/Frontend-React_19_+_Vite_6-61DAFB)](#technology-stack)
[![AI Model](https://img.shields.io/badge/Workers_AI-Llama_3.3_70B-F38020)](#architecture)

An evidence-backed AI workspace built by **Team S8UL** for **CodeAstra India 2026** that turns unstructured client emails, chat transcripts, and discovery notes into verified requirement analyses, prioritized clarification questions, and editable, exportable project briefs.

- **Live Application:** [https://briefready-iota.vercel.app/](https://briefready-iota.vercel.app/)
- **GitHub Repository:** [https://github.com/cooodddeee-hub/BriefReady](https://github.com/cooodddeee-hub/BriefReady)

---

## Table of Contents

- [Problem Statement](#problem-statement)
- [Our Solution](#our-solution)
- [Key Features](#key-features)
- [How It Works](#how-it-works)
- [Technology Stack](#technology-stack)
- [Architecture](#architecture)
- [API Overview](#api-overview)
- [Local Development](#local-development)
- [Deployment](#deployment)
- [Security and Reliability](#security-and-reliability)
- [Limitations](#limitations)
- [Team Contributions](#team-contributions)
- [Acknowledgements and AI Disclosure](#acknowledgements-and-ai-disclosure)

---

## Problem Statement

Early client project requests rarely arrive as clean specifications. They typically mix explicit deliverables, vague adjectives (`"modern"`, `"simple"`, `"ASAP"`), conditional wishes (`"maybe online ordering if it's easy"`), and unstated technical or operational assumptions.

When engineering and product teams estimate or start building directly from unverified messages, common problems follow:

- **Hidden scope gaps:** Essential details around content management, integrations, timelines, and budget remain unspoken until mid-sprint.
- **Silent assumptions:** Teams interpret ambiguous phrasing differently from clients, creating rework and misaligned expectations.
- **Unverifiable AI summaries:** Standard AI summaries often paraphrase or invent requirements without tying each finding back to the client's actual words.

---

## Our Solution

**BriefReady** introduces a deterministic verification layer between AI extraction and client sign-off.

Rather than outputting an unchecked wall of text, BriefReady separates every client request into **Confirmed**, **Unclear**, and **Missing** findings, verifies that every confirmed or unclear claim matches a verbatim quote from the source message, flags any unverified AI claims for human review, drafts focused discovery questions for unresolved items, and compiles an editable Project Brief ready to copy or export as PDF or DOCX.

---

## Key Features

- **AI-Powered Requirement Extraction:** Structured JSON-schema extraction powered by Cloudflare Workers AI (`@cf/meta/llama-3.3-70b-instruct-fp8-fast`).
- **Three-Way Requirement Classification:** Separates client input into **Confirmed Requirements**, **Unclear Requirements**, and **Missing Requirements**.
- **Deterministic Evidence Quote Verification:** Backend checks (`originalRequest.includes(evidence)`) verify that every confirmed and unclear item carries an exact verbatim quote; items missing a matching quote are isolated into **Needs Human Review** (`missing_evidence` or `quote_not_found`) instead of appearing as verified.
- **Requirement Coverage Checks:** Identifies sentence/clause coverage (`totalClauses`, `coveredClauses`, `uncoveredClauses`) and alerts reviewers when parts of the client request remain uncovered.
- **Prioritized Clarification Questions:** Generates actionable, non-leading follow-up questions with priority levels, categories, rationale (*"Why this matters"*), optional client-facing suggestions, and references back to unclear/missing requirement IDs.
- **Live Editable Project Brief:** Interactive editor covering Project Title, Project Overview, Client Goals, Confirmed Requirements, Proposed Deliverables, Scope Included, Scope Excluded, Timeline & Milestones, Budget Summary, Technical Requirements, Unresolved Decisions, and Acceptance Criteria.
- **Transparent Grounding Statuses:** Badges distinguish **`Confirmed`**, **`Proposed`**, and **`To Be Confirmed`** items across sections, backed by a `"Restore Generated"` reset control and overwrite guard when regenerating over unsaved edits.
- **Multi-Format Exports:** One-click plain-text copy alongside server-generated multi-page **PDF** (`POST /api/brief/pdf`) and **DOCX** (`POST /api/brief/docx`) downloads.
- **Unicode-Aware PDF Export (Offline Fonts):** Uses `pdfkit` with locally bundled **SIL OFL 1.1 Google Noto Fonts** (`Noto Sans` plus Devanagari, Bengali, Gujarati, Gurmukhi, Kannada, Malayalam, Tamil, and Telugu) so PDF generation makes zero external runtime network requests. See [Limitations](#limitations) for supported script boundaries.

---

## How It Works

BriefReady follows a linear five-step workflow inside the studio workspace:

1. **Paste Request** — Enter a client message (up to `10,000` characters) or load the built-in sample request.
2. **Analyze** — Send the request to `POST /api/analyze` to extract requirements, verify verbatim source quotes, flag unverified items, and check clause coverage.
3. **Clarify** — Call `POST /api/questions` to turn unclear, missing, flagged, and uncovered items into prioritized discovery questions.
4. **Generate Brief** — Call `POST /api/brief` to compile verified facts, proposed deliverables, timeline milestones, budget status, and unresolved decisions into an editable brief.
5. **Export** — Edit sections inline as needed, copy formatted text, or export downloadable `.pdf` and `.docx` documents.

---

## Technology Stack

All dependencies below are verified from the workspace `package.json` manifests:

| Layer | Technologies & Packages |
| --- | --- |
| **Frontend (`client/`)** | React `^19.0.0`, React DOM `^19.0.0`, TypeScript `^5.8.2`, Vite `^6.2.0`, Tailwind CSS `^4.0.9` (`@tailwindcss/vite`) |
| **Backend (`server/`)** | Node.js (`>=20.0.0`), Express `^4.21.2`, TypeScript `^5.8.2`, `cors` `^2.8.5`, `dotenv` `^16.4.7`, `tsx` `^4.19.3` (dev) |
| **Shared Contracts (`shared/`)** | TypeScript `^5.8.2`, Zod `^4.6.7` |
| **AI Provider & Model** | Cloudflare Workers AI REST API (`@cf/meta/llama-3.3-70b-instruct-fp8-fast`) |
| **Document Export** | `pdfkit` `^0.21.0` + bundled SIL OFL 1.1 Noto Sans fonts (`server/assets/fonts/`), `docx` `^9.16.2` |
| **Hosting** | Vercel (Frontend), Render (Backend Web Service) |

---

## Architecture

BriefReady is organized as an **npm workspaces** monorepo (`shared/`, `server/`, `client/`) so both browser and server enforce identical Zod schemas and TypeScript contracts.

```text
briefready/
├── client/   # React 19 + Vite + Tailwind CSS v4 SPA (hosted on Vercel)
├── server/   # Express + TypeScript API, AI grounding & PDF/DOCX exporters (hosted on Render)
└── shared/   # Shared Zod validation schemas & inferred TypeScript types
```

```mermaid
flowchart LR
    User["Browser / React 19 SPA<br/>(Vercel: briefready-iota.vercel.app)"]
    Shared["@briefready/shared<br/>Zod Schemas & Types"]
    API["Render Express Backend<br/>Rate Limiter + CORS + Route Handlers"]
    Verify["Deterministic Guards<br/>Evidence Verifier & Coverage Checker"]
    CF["Cloudflare Workers AI<br/>@cf/meta/llama-3.3-70b-instruct-fp8-fast"]
    PDF["PDF Exporter<br/>PDFKit + Bundled Noto Sans Fonts"]
    DOCX["DOCX Exporter<br/>docx Library"]

    User -- "HTTPS JSON (/api/analyze, /api/questions, /api/brief)" --> API
    User -. "Imports schemas/types" .-> Shared
    API -. "Validates payloads" .-> Shared
    API -- "Prompts + JSON Schema (timeout/1-retry)" --> CF
    CF -- "Raw structured JSON" --> Verify
    Verify -- "Verified / Needs Review findings" --> API
    User -- "POST /api/brief/pdf" --> API
    User -- "POST /api/brief/docx" --> API
    API -- "Generates .pdf" --> PDF
    API -- "Generates .docx" --> DOCX
    PDF -- "application/pdf (no-store)" --> User
    DOCX -- ".docx binary (no-store)" --> User
```

---

## API Overview

All endpoints are registered in [`server/src/app.ts`](./server/src/app.ts) and implemented under [`server/src/routes/`](./server/src/routes/):

| Method & Path | Purpose | Rate Limited |
| --- | --- | --- |
| `GET /api/health` | Returns backend health status and runtime uptime metadata. | No |
| `POST /api/ai/test` | Smoke-tests Cloudflare Workers AI JSON-mode connectivity with a message prompt. | Yes (`60 req / 60s` per IP) |
| `POST /api/analyze` | Validates a client request (`1`–`10,000` trimmed chars), extracts `confirmed`/`unclear`/`missing` requirements, runs verbatim quote verification, populates `needsReview`, and computes clause coverage. | Yes (`60 req / 60s` per IP) |
| `POST /api/questions` | Generates prioritized clarification questions derived from unclear, missing, flagged, and uncovered items. | Yes (`60 req / 60s` per IP) |
| `POST /api/brief` | Compiles verified analysis (and optional clarification questions) into a structured editable `ProjectBrief`. | Yes (`60 req / 60s` per IP) |
| `POST /api/brief/pdf` | Validates an edited `ProjectBrief` and streams a formatted `.pdf` (`application/pdf`, `Cache-Control: no-store`). | Yes (`60 req / 60s` per IP) |
| `POST /api/brief/docx` | Validates an edited `ProjectBrief` and streams a `.docx` Word document (`application/vnd.openxmlformats-officedocument.wordprocessingml.document`, `Cache-Control: no-store`). | Yes (`60 req / 60s` per IP) |

---

## Local Development

### Prerequisites

- **Node.js** `>= 20.0.0`
- **npm** `>= 10.0.0`

### Setup & Running Locally

1. **Install dependencies cleanly from the lockfile:**

   ```bash
   npm ci
   ```

2. **Configure local environment variables:**

   Copy [`server/.env.example`](./server/.env.example) to `server/.env` (and optionally [`client/.env.example`](./client/.env.example) to `client/.env`):

   ```bash
   cp server/.env.example server/.env
   cp client/.env.example client/.env
   ```

   Edit `server/.env` locally with your own Cloudflare Workers AI values (create an API token with **Workers AI Read/Run** permissions in your Cloudflare dashboard):

   - `PORT=3001`
   - `NODE_ENV=development`
   - `CLIENT_ORIGIN=http://localhost:5173`
   - `TRUST_PROXY_HOPS=0`
   - `CLOUDFLARE_ACCOUNT_ID=<your-account-id>`
   - `CLOUDFLARE_API_TOKEN=<your-api-token>`
   - `CLOUDFLARE_AI_MODEL=@cf/meta/llama-3.3-70b-instruct-fp8-fast`
   - `CLOUDFLARE_AI_TIMEOUT_MS=45000`
   - `CLOUDFLARE_AI_MAX_TOKENS=2048`

   > **Security note:** Never place `CLOUDFLARE_ACCOUNT_ID` or `CLOUDFLARE_API_TOKEN` inside `client/.env` or commit `server/.env` to Git. Keep `VITE_API_BASE_URL` blank locally so Vite proxies `/api/*` requests directly to `http://localhost:3001` (see [`client/vite.config.ts`](./client/vite.config.ts)).

3. **Start the development servers:**

   ```bash
   npm run dev
   ```

   - **Frontend:** `http://localhost:5173`
   - **Backend API:** `http://localhost:3001` (health check: `GET http://localhost:3001/api/health`)

### Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Build `shared` and run `shared`, `server`, and `client` together in watch mode |
| `npm run dev:server` | Build `shared` and start only the Express backend (`tsx watch`) |
| `npm run dev:client` | Build `shared` and start only the Vite frontend |
| `npm run typecheck` | Build `shared` and run `tsc --noEmit` across `shared`, `server`, and `client` |
| `npm test` | Build `shared` and run automated test suites (`server` and `client`) |
| `npm run build` | Build `shared`, `server` (including `dist/assets/fonts`), and `client` (`client/dist`) |
| `npm run build:server` | Build `shared` and `server` for backend deployment |
| `npm run build:client` | Build `shared` and `client` for static frontend deployment |
| `npm run start:server` | Start the compiled backend server (`node server/dist/index.js`) |
| `npm audit` | Check workspace dependencies for known security advisories |

---

## Deployment

BriefReady separates static UI hosting, API/document processing, and AI inference:

### 1. Frontend — Vercel

Configured via [`vercel.json`](./vercel.json):
- **Live URL:** [https://briefready-iota.vercel.app/](https://briefready-iota.vercel.app/)
- **Install Command:** `npm ci`
- **Build Command:** `npm run build:client`
- **Output Directory:** `client/dist`
- **Required Environment Variable Name:**
  - `VITE_API_BASE_URL` — Public HTTPS origin of the Render backend (no trailing slash).

### 2. Backend — Render Web Service (Node.js)

Configured from repository root `.`:
- **Build Command:** `npm ci && npm run build:server` (compiles `shared`, compiles `server`, and copies `server/assets/fonts` to `server/dist/assets/fonts`)
- **Start Command:** `npm run start:server` (binds to `0.0.0.0` on `process.env.PORT`)
- **Health Check Path:** `/api/health`
- **Required / Supported Environment Variable Names:**
  - `NODE_ENV` (`production`)
  - `CLIENT_ORIGIN` (exact Vercel frontend origin, e.g. `https://briefready-iota.vercel.app`)
  - `TRUST_PROXY_HOPS` (`1` for a single reverse-proxy hop in Render)
  - `CLOUDFLARE_ACCOUNT_ID`
  - `CLOUDFLARE_API_TOKEN`
  - `CLOUDFLARE_AI_MODEL` (`@cf/meta/llama-3.3-70b-instruct-fp8-fast`)
  - `CLOUDFLARE_AI_TIMEOUT_MS` (minimum `45000` enforced in production)
  - `CLOUDFLARE_AI_MAX_TOKENS` (default `2048`)

### 3. AI Inference — Cloudflare Workers AI

Called exclusively server-side by the Render backend over HTTPS REST (`/client/v4/accounts/{accountId}/ai/run/{model}`).

---

## Security and Reliability

Implemented safeguards in [`server/src/`](./server/src/):

- **Server-Side Secret Isolation:** Cloudflare credentials exist only in server environment configuration and are never sent to the browser or exposed in client bundles. `/api/health` intentionally stays available even if AI credentials are absent; AI routes return sanitized `503` errors when unconfigured.
- **Strict CORS Restriction:** Cross-origin browser requests are allowed only when `Origin` matches the normalized `CLIENT_ORIGIN` (`GET`, `POST`, `OPTIONS`, `credentials: false`).
- **HTTP Hardening & Body Limits:** `x-powered-by` is disabled; responses set `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `X-Permitted-Cross-Domain-Policies: none`, and `Permissions-Policy`; JSON payloads are capped at `1mb`.
- **Zod Input Validation:** All request and AI/brief/export payloads are parsed against strict Zod schemas on both client and server.
- **Rate Limiting:** Fixed-window per-IP rate limiting (`60` requests per `60` seconds) protects `/api/ai`, `/api/analyze`, `/api/questions`, and `/api/brief` (`/api/health` exempt), respecting `TRUST_PROXY_HOPS`.
- **Bounded Timeout & Retry Strategy:** AI requests enforce `CLOUDFLARE_AI_TIMEOUT_MS` (at least `45,000 ms` in production) and perform at most **1 automatic retry** (after `250 ms`) strictly on transient errors (timeouts, network failures, `429`, `500`, `502`, `503`, `504`). Auth errors (`401`/`403`) and validation errors fail fast without retrying.
- **Sanitized Error Handling & Logging:** Operational logs include sanitized metadata (`requestId`, operation, model, attempt, elapsed time, HTTP status, error category) and never log tokens, account IDs, or full client prompts.
- **Deterministic Evidence Verification:** Protects against silent quote fabrication by moving unverified items into `needsReview` rather than treating them as confirmed scope. *(This reduces but cannot eliminate upstream model inaccuracies; see [Limitations](#limitations).)*

---

## Limitations

- **Probabilistic AI Output:** Extraction quality depends on Cloudflare Workers AI (`@cf/meta/llama-3.3-70b-instruct-fp8-fast`). Even with JSON-schema prompting and deterministic quote verification, outputs can miss nuance or misclassify edge cases.
- **Human Review Remains Necessary:** Flagged items (`Needs Human Review`), incomplete coverage warnings, and `[To Be Confirmed]` fields require human review before sending to a client.
- **Single-Instance In-Memory Rate Limiting:** Rate-limit counters live in Node process memory inside a single backend instance and are not shared across horizontal replicas or persisted across restarts.
- **DOCX Visual Rendering Not Independently Verified:** `.docx` generation (`docx`) is covered by unit/integration ZIP and structural tests, and browser download flows work end-to-end, but page-layout rendering inside desktop Microsoft Word or LibreOffice has not been independently verified.
- **PDF Unicode Script Boundaries:** Bundled offline Noto fonts support Latin, extended Latin, common symbols (including `₹`), and major Indic scripts (Devanagari, Bengali, Gujarati, Gurmukhi, Kannada, Malayalam, Tamil, Telugu). Characters outside those bundled fonts (such as CJK, Arabic, Hebrew, or emoji) fall back safely to replacement glyphs (`U+FFFD`), and bold/italic styling in non-Devanagari Indic fonts falls back to regular weight.
- **No Persistent User Accounts or Database Storage:** Workspace state is client-session scoped (`intro` flag in `sessionStorage` and in-memory React state); refreshing clears unsaved analysis and brief edits.

---

## Team Contributions

**Team S8UL — CodeAstra India 2026**

- **Raj:** Project leadership, full-stack development, AI integration, UI/UX, deployment and testing.
- **Harsh:** Team member, S8UL.

---

## Acknowledgements and AI Disclosure

- **AI Inference Disclosure:** BriefReady uses **Cloudflare Workers AI** running Meta's **`@cf/meta/llama-3.3-70b-instruct-fp8-fast`** model to extract structured project requirements, clarification questions, and draft brief content from user-supplied text. All AI-generated claims remain subject to deterministic backend quote checks and user editing prior to export.
- **Third-Party Open-Source Libraries & Assets:** Built with [React](https://react.dev/), [Vite](https://vite.dev/), [Tailwind CSS](https://tailwindcss.com/), [Express](https://expressjs.com/), [Zod](https://zod.dev/), [PDFKit](https://pdfkit.org/), [docx](https://docx.js.org/), and [Google Noto Fonts](https://github.com/notofonts/noto-fonts) (licensed under the **SIL Open Font License, Version 1.1**; see [`server/assets/fonts/OFL-LICENSE.txt`](./server/assets/fonts/OFL-LICENSE.txt)).
- **Hackathon Attribution:** Created by **Team S8UL** as an independent project for **CodeAstra India 2026**. Reference to the hackathon denotes participation only and does not imply official sponsorship or endorsement by the event organizers.
