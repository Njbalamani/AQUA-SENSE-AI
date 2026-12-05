# AquaSense AI - Frontend

React 19 + TypeScript single-page application for the AquaSense AI platform.

## Stack

- React 19
- TypeScript 5.7
- Vite 6
- React Router 7
- Axios with JWT refresh-and-retry
- Recharts 2.15
- lucide-react
- Custom dark aqua design system

## Setup

```bash
npm install
npm run dev
```

The dev server runs on `http://127.0.0.1:5173` and proxies `/api` and `/media` to `http://127.0.0.1:8000`.

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Vite dev server |
| `npm run typecheck` | Run TypeScript in no-emit mode |
| `npm run build` | Create a production build in `dist/` |
| `npm run preview` | Preview the production build on port 4173 |

## Environment

Copy `.env.example` to `.env` and adjust if the API is not proxied:

```text
VITE_API_BASE_URL=/api
```

For a deployed API on a different origin:

```text
VITE_API_BASE_URL=https://aquasense-api.onrender.com/api
```

The backend must include the frontend origin in `CORS_ALLOWED_ORIGINS`.

## Routes

| Path | Page |
| --- | --- |
| `/login` | Login |
| `/register` | Registration |
| `/` | Network overview dashboard |
| `/sources` | Water sources |
| `/samples` | Water samples |
| `/quality` | Measurements, trends, thresholds |
| `/predictions` | Quality predictions and feature scoring |
| `/risk` | Contamination risk |
| `/consumption` | Consumers and usage records |
| `/anomalies` | Anomaly detection |
| `/reservoirs` | Reservoirs and telemetry |
| `/distribution` | Zones, schedules, records, interruptions |
| `/forecasting` | Demand forecasting |
| `/notifications` | Alerts |
| `/models` | ML model registry |
| `/audit` | Activity history |
| `/users` | User directory (admin) |
| `/profile` | Account and profile |
| `/reports` | Summaries and CSV exports |

Unknown routes render a not-found page. Protected routes require authentication; role-gated routes use the shared role groups from `src/lib/constants.ts`.

## Source layout

```text
src/
├── components/
│   ├── AuthShell.tsx       Public auth layout
│   ├── Charts.tsx          Recharts wrappers
│   ├── FeatureFields.tsx   Shared ML feature form
│   ├── Layout.tsx          Sidebar, navigation, notifications
│   └── ui.tsx              Buttons, cards, fields, badges, modals
├── lib/
│   ├── api.ts              Axios instance, JWT refresh, helpers
│   ├── auth.tsx            Auth provider and role helpers
│   ├── constants.ts        Roles, tones, option lists
│   ├── format.ts           Date/number formatting
│   ├── hooks.ts            Data-fetching hooks
│   └── types.ts            Shared TypeScript interfaces
├── pages/                  21 routed pages
├── App.tsx                 Routing and guards
├── index.css               Design system
└── main.tsx                Application bootstrap
```

## Build

```bash
npm run typecheck
npm run build
```

The production build is written to `dist/`. `vercel.json` contains the SPA rewrite rule for Vercel. For Netlify, configure an equivalent `/* -> /index.html` redirect.
