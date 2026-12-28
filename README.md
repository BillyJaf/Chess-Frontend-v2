# Chess Frontend v2

A TypeScript and React frontend client for the Rust chess API at [BillyJaf/Chess-Backend-Lambda](https://github.com/BillyJaf/Chess-Backend-Lambda). It is an AI-assisted UI/UX redesign of the original client at [BillyJaf/Chess-Frontend-v1](https://github.com/BillyJaf/Chess-Frontend-v1), built over the exact same `src/api/` client contract and backend endpoints.

All chess rules, legal move generation, FEN validation, and engine move computation live in the Rust backend. This repository is strictly a thin, intentionally stateless UI client over its HTTP JSON API (no `localStorage` or `sessionStorage` persistence — every browser load starts a clean session). The app runs locally against the backend via Vite's dev proxy or against a deployed Lambda URL via `VITE_API_BASE_URL`.

## Features

- **Interactive Chessboard:** Click-to-move and pointer drag-and-drop with smooth piece glide animations, legal-move dots and capture rings, last-move and check highlights, board orientation flipping, and inline pawn promotion popovers (`Q` / `R` / `B` / `N` or arrow-key selection)
- **Planning Annotations:** Right-click squares to highlight them and right-drag between squares to draw planning arrows (automatically cleared on moves or left-click)
- **Configurable Bot & Always-Advanced Hints:** Play as `White`, `Black`, or `Random` against `Beginner`, `Intermediate`, or `Advanced` bot models (switchable mid-game from the opponent strip with a live thinking indicator and elapsed timer), plus a toggleable, cancellable **Hint** button that always queries the `advanced` model and renders a move arrow on the board
- **Move Replay & Game Controls:** Interactive SAN move list (collapsing into a compact horizontal move ribbon on narrow mobile viewports) with transport controls (`First`, `Previous`, `Next`, `Latest`), **Back to Live** banner, **Undo** (turn rollback with automatic `/legal_moves` refill), inline-confirmed **Resign**, and one-click **Copy FEN** and **Copy PGN** export
- **Custom Positions & Presets:** New Game modal with curated position presets (`Standard`, `Queen Endgame`, `King & Pawn`, `Mate in 2`), a live FEN mini-board preview, clipboard paste/clear helpers, and backend FEN validation
- **Endgame & Recovery UX:** Checkmate, stalemate, insufficient material, 50-move rule warning/draw, and resignation handling with persistent sidebar summaries and a Game Over modal (`Rematch`, `Swap Sides`, `New Game`, `Review Board`), inline API error recovery (`Retry` / `Undo Move`), live **Backend Status Pill** (`/health_check`), and a `beforeunload` refresh guard while an active game is in progress
- **Appearance & Synthesised Audio:** Dark and Light themes, 3 board palettes (`Classic Walnut`, `Tournament Slate`, `Forest Linen`), toggles for board coordinates, legal move hints, piece animations, and Web Audio API synthesised wooden move/capture/castle/check/promotion/game-over sounds

## Repository Layout

```text
├── docs/screenshots/                 # v2 UI screenshots referenced below
├── public/
│   ├── favicon.ico
│   └── assets/pieces/*.svg           # 12 crisp SVG piece sprites (wK..bP)
└── src/
    ├── api/
    │   ├── client.ts                 # Typed HTTP JSON client + ApiError handling
    │   ├── converters.ts             # Wire DTO -> UI state mappers
    │   ├── types.ts                  # Backend API request/response types
    │   └── *.test.ts                 # Vitest API client & converter contract tests
    └── ui/
        ├── components/
        │   ├── game/                 # Game workspace, Board/TileBoard/PieceBoard,
        │   │                         # MoveArrowOverlay, PlayerStrip, GameSidebar,
        │   │                         # MoveList, GameActionsBar, PromotionPopover,
        │   │                         # GameOverModal & component integration tests
        │   └── general/              # NavigationBar, AppearancePopover,
        │                             # BackendStatusPill, NewGameModal, FenMiniPreview
        ├── context/                  # GameSettings, GameVisuals, UiPreferences & reducer
        ├── hooks/                    # useBeforeUnloadGuard (+ tests)
        ├── themes/                   # Design tokens (tokens.css), MUI theme & board palettes
        ├── types/                    # Frontend domain types
        └── utils/                    # Board interaction, highlights, material, SAN/PGN,
                                      # presets, Web Audio synthesiser, bot API wrappers & tests
```

## Backend API Contract

The client (`src/api/client.ts`) expects a running [BillyJaf/Chess-Backend-Lambda](https://github.com/BillyJaf/Chess-Backend-Lambda) instance exposing:

| Endpoint             | Request Body                                                              | Purpose                                                                              |
| -------------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `GET /health_check`  | —                                                                         | Backend liveness check powering the navbar status pill                               |
| `POST /validate_fen` | `{ "fen": "<fen>" }`                                                      | Validates custom starting FEN strings (skipped for standard starting positions)      |
| `POST /legal_moves`  | `{ "fen": "<fen>" }`                                                      | Returns `game_over` status and legal moves for initial loads and post-Undo refill    |
| `POST /best_move`    | `{ "fen": "<fen>", "model": "beginner" \| "intermediate" \| "advanced" }` | Computes bot replies using the selected difficulty, or Hints (`"model": "advanced"`) |

`game_over` is `"White" | "Black" | "Stalemate" | "InsufficientMaterial" | "FiftyMoveRule" | null`. Non-2xx `{ "error": "<message>" }` responses and network failures surface inline recovery banners (or error toasts for non-blocking actions like Hint/clipboard), and in-flight requests are cancelled via `AbortController` on undo, resignation, hint cancel, modal close, or starting a new game.

## Local Development

### Prerequisites

- Node.js `>= 20` and `npm`
- [Chess-Backend-Lambda](https://github.com/BillyJaf/Chess-Backend-Lambda) running locally on `http://localhost:9000` (see the backend README for `cargo lambda watch --release` instructions)

### Setup & Run

```bash
npm ci
npm run dev
```

Open `http://localhost:5173`. When `VITE_API_BASE_URL` is unset in development, requests go to `/api/*` and Vite proxies them to `http://localhost:9000/*` (avoiding browser CORS issues with `cargo lambda watch`).

To point at a different local port or a deployed backend URL, copy `.env.example` to `.env.local` and set:

- `VITE_API_PROXY_TARGET` — target URL for Vite's `/api` dev proxy (default: `http://localhost:9000`)
- `VITE_API_BASE_URL` — direct API base URL (required for production builds; bypasses the dev proxy)

### Scripts

| Command                | Description                                              |
| ---------------------- | -------------------------------------------------------- |
| `npm run dev`          | Start Vite dev server with `/api` proxy                  |
| `npm test`             | Run Vitest unit, API contract, and React component tests |
| `npm run lint`         | Run ESLint across the repository                         |
| `npm run format:check` | Check Prettier formatting                                |
| `npm run format`       | Format repository files with Prettier                    |
| `npm run build`        | Type-check (`tsc -b`) and build for production           |
| `npm run preview`      | Preview the production build locally                     |

## Tech Stack

React 19, TypeScript 5.8 (strict), Vite 6, Material UI 7, Lucide Icons, Vitest + React Testing Library, ESLint 9, Prettier.

## Screenshots

### Gameplay

<img width="1280" height="720" alt="Mid-game position with check indicator, move list, captured pieces, and hint arrow" src="docs/screenshots/gameplay.png" />

### Default Position

<img width="1280" height="720" alt="Default starting position in Dark mode" src="docs/screenshots/default.png" />

### New Game Modal

<img width="1280" height="720" alt="New game modal with starting position presets, mini-board preview, and FEN input" src="docs/screenshots/new-game-modal.png" />

### Pawn Promotion Popover

<img width="1280" height="720" alt="Inline pawn promotion popover anchored to the promotion square" src="docs/screenshots/promotion-popover.png" />

### Game Over Modal

<img width="1280" height="720" alt="Game over modal showing checkmate summary, stats, and rematch controls" src="docs/screenshots/game-over-modal.png" />
