# Usage

Animekun is a single-package client-side React + Vite application. All anime metadata, search, genres, episode mappings, and player embeds are fetched directly in the browser with client-side TTL caching and toast error handling—no backend API server or `.env` configuration is required.

## Prerequisites

Install the following before starting:

- [Git](https://git-scm.com/)
- [Node.js](https://nodejs.org/) 18 or newer
- [pnpm](https://pnpm.io/installation) 9 or newer

## Clone and install

```bash
git clone https://github.com/Subhajeetch/animekun-site.git
cd animekun-site
pnpm install
```

## Run locally

Start the Vite development server:

```bash
pnpm dev
```

Open the site at [http://localhost:5173](http://localhost:5173).

## Build, check, and test

Run verification scripts from the repository root:

```bash
pnpm check-types
pnpm lint
pnpm test
pnpm build
```

You can also preview the compiled production bundle locally before deploying:

```bash
pnpm preview
```

## Deploy to Cloudflare Pages

Because Animekun is a fully client-side React + Vite SPA, it deploys directly to Cloudflare Pages with no serverless backend or environment variables:

1. Open the Cloudflare dashboard, go to **Workers & Pages** → **Create** → **Pages** → **Connect to Git**.
2. Select your repository and branch.
3. Configure the build settings:
   - **Framework preset:** `Vite` (or `None`)
   - **Build command:** `pnpm build`
   - **Build output directory:** `dist`
4. Optional environment variable: set `NODE_VERSION` to `20` (or `22`) if Cloudflare defaults to an older Node.js runtime. No `API_URL` or secret keys are required.
5. Click **Save and Deploy**.

### Routing and Caching Notes

- Cloudflare Pages automatically serves `dist/index.html` in SPA mode for client-side routes (`/home`, `/genres`, `/genre/:genre`, `/anime/:animeId`, `/watch/:animeId`, `/watch-list`, `/history`) when no `404.html` file is present.
- `public/_headers` configures immutable long-lived caching (`max-age=31536000, immutable`) for Vite's hashed assets under `/assets/*`.
