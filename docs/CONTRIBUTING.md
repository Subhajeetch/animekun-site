# Contributing to Animekun

Thank you for considering a contribution to Animekun. Bug fixes, features, documentation improvements, and thoughtful feedback are welcome.

## Before you start

Please:

- Search existing [issues](https://github.com/Subhajeetch/animekun-site/issues) and [pull requests](https://github.com/Subhajeetch/animekun-site/pulls) before opening a new one.
- Read the [usage guide](USAGE.md) to understand the local development and Cloudflare Pages deployment setup.
- Be respectful and constructive in issues, pull requests, and discussions.

For small fixes such as documentation updates or clear bug fixes, you can open a pull request directly. For new features, architecture changes, or breaking changes, open an issue first so the approach can be discussed.

## Development setup

### Requirements

- [Git](https://git-scm.com/)
- [Node.js](https://nodejs.org/) 18 or newer
- [pnpm](https://pnpm.io/installation) 9 or newer

The repository declares pnpm `9.0.0` as its package manager. After installing Node.js, you can enable that version with Corepack:

```bash
corepack enable
corepack prepare pnpm@9.0.0 --activate
```

### Fork and clone

1. Fork the [Animekun repository](https://github.com/Subhajeetch/animekun-site/fork).
2. Clone your fork and enter the repository:

```bash
git clone https://github.com/<your-username>/animekun-site.git
cd animekun-site
```

3. Install dependencies:

```bash
pnpm install
```

4. Create a branch for your change:

```bash
git switch -c type/descriptive-name
```

Use a descriptive branch prefix:

- `feature/` for new functionality
- `fix/` for bug fixes
- `docs/` for documentation changes
- `refactor/` for code refactoring
- `chore/` for maintenance work

## Project structure

```text
.
├── assets/                    # Repository-level README assets and screenshots
├── docs/                      # Contribution and usage documentation
├── public/                    # Static assets and Cloudflare Pages `_headers`
├── src/
│   ├── components/            # Shared UI primitives, header/navbar/search, ErrorBoundary
│   ├── config/                # API endpoints, timeouts, cache TTLs, social links
│   ├── hooks/                 # Custom React hooks
│   ├── lib/                   # Shared styling/class helpers
│   ├── pages/                 # Route views (home, catalog, genres, detail, watch, list, history, 404)
│   ├── services/              # Client-side API clients (AniList GraphQL, ani.zip)
│   ├── styles/                # Tailwind CSS v4 tokens and route stylesheets
│   ├── test/                  # Vitest setup and test files
│   ├── types/                 # Consolidated TypeScript domain types
│   ├── utils/                 # Error mapping, TTL cache, storage, embed server helpers
│   ├── App.tsx                # Client router and top-level providers
│   └── main.tsx               # React entry point
├── eslint.config.js           # ESLint flat configuration
├── index.html                 # Vite HTML entry point
├── package.json               # Dependencies and npm scripts
├── tsconfig.json              # TypeScript compiler config for app source
├── tsconfig.node.json         # TypeScript compiler config for Vite/Vitest configs
├── vite.config.ts             # Vite build configuration
└── vitest.config.ts           # Vitest unit/component test configuration
```

## Making changes

Start the local development server:

```bash
pnpm dev
```

The application is available at [http://localhost:5173](http://localhost:5173).

Before submitting a change, run the full check suite:

```bash
pnpm check-types
pnpm lint
pnpm test
pnpm build
```

Use the repository's existing patterns, client service helpers, and toast error mapping (`notifyApiError`) for network operations. Update documentation when commands, configuration, user-visible behavior, or deployment steps change.

## Submitting a pull request

1. Review your changes and remove debug code and temporary files.
2. Run `pnpm check-types`, `pnpm lint`, `pnpm test`, and `pnpm build`.
3. Commit with a clear message.
4. Push your branch:

```bash
git push origin type/descriptive-name
```

5. Open a pull request against the target branch.

## Commit messages

Use the [Conventional Commits](https://www.conventionalcommits.org/) format:

```text
type(scope): short description
```

Common types include:

- `feat` - new functionality
- `fix` - a bug fix
- `docs` - documentation changes
- `refactor` - code changes without changing behavior
- `test` - tests or test-related changes
- `chore` - maintenance and dependency updates

Examples:

```text
feat(watch): remember preferred embed server per user
fix(anilist): handle transient rate limit retries cleanly
docs: update Cloudflare Pages deployment steps
```

## Code style

- Use clear, descriptive names.
- Keep functions and components focused.
- Follow the formatting and patterns already used in the surrounding code.
- Add comments only when they clarify non-obvious logic.
- Keep changes focused and avoid unrelated modifications.

Thank you for helping improve Animekun!
