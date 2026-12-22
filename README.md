# Cohivra

**Live website** · [cohivra.vercel.app](https://cohivra.vercel.app)

A personal project management tool for projects, tasks, tickets with screenshots, written documents, meetings,
minutes, files and documents, on the web and on mobile.

Open [Cohivra.code-workspace](Cohivra.code-workspace) in VS Code for a two-folder Explorer.
The workspace terminal starts at the repository root so `npm run dev` starts both services.
Open the repository folder directly to browse the shared packages, mobile app, docs and root configuration.

| Folder | Contents |
| --- | --- |
| `frontend/web` | React and TypeScript website with Vite and React Router |
| `backend/api` | Laravel API for website workspace reads, writes and invitations |
| `backend/engine` | Rust workspace validation and project reports |
| `backend/supabase` | PostgreSQL migrations and access-rule tests |
| `backend/scripts` | Development server, setup and backend test launcher |
| `apps/mobile` | React Native (Expo) app for Android and iOS |
| `packages/shared` | Design tokens, types, business rules, data stores |
| `packages/editor` | The Word-style editor, screenshot markup, import and download formats (used by both apps) |
| `docs` | Setup, deployment, design and feature status |

## Run it

For the website use Node.js 22.12 or newer, PHP 8.3+ with cURL, Composer 2 and stable Rust with Cargo.
See [Website backend setup](docs/BACKEND.md) for prerequisites and deployment.

```powershell
npm install
npm run setup:backend
```

```powershell
npm run dev
```

Open [Cohivra](http://localhost:3000) in Chrome or Edge. To use port 4000, run `npm run dev -- --port 4000`.
Keep using the same port to access your existing local browser data.

Run `npm run build` for a type-checked website build in `frontend/web/dist`.
Run `npm run preview` to serve it with the local API, or use `npm run preview -- --port 4000` alongside development.

For the phone app

```powershell
npm run mobile
```

## Where your work is kept

Personal mode saves work on the device. Signed-in website workspaces use Supabase PostgreSQL through Laravel
and Rust. Google sign-in, file storage and live updates use Supabase directly. Changing modes keeps the two
sets of records separate.

- **Backup:** Settings > Backup saves everything, including files and any legacy audio, as one file. Restoring that file works
  on either app, which is also how to move work between computer and phone.
- **Sharing:** Settings > Share my work makes a view-only web page that anyone can open without an account.

For online mode see [docs/SETUP.md](docs/SETUP.md).

## Check it

```powershell
npm run check
```

See [docs/SETUP.md](docs/SETUP.md), [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md), [docs/DESIGN.md](docs/DESIGN.md) and [docs/STATUS.md](docs/STATUS.md).
"# Project-Management-Tool" 
