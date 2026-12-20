# SkillOra — Skill Sharing & Learning Marketplace

SkillOra is a MERN application where members discover learning partners, exchange skills, schedule sessions, message one another, join learning groups and communities, follow personalized roadmaps, take assessments, and earn XP.

## Project structure

- `frontend/` — React 19 + Vite application
- `backend/` — Node.js + Express API, Mongoose models and Socket.IO
- MongoDB — application data store

## Requirements

- Node.js 20.19+ (or Node.js 22.12+)
- npm
- MongoDB (local or Atlas)

## Backend setup

```bash
cd backend
npm install
copy .env.example .env
```

Set `MONGO_URI` and a strong `JWT_SECRET` in `backend/.env`. Messaging request acceptance and community creation use MongoDB transactions, so a local MongoDB instance must run as a replica set; MongoDB Atlas already supports this. SMTP credentials are optional unless email verification is enabled. `OPENAI_API_KEY` is optional; roadmap generation falls back to built-in templates when it is not configured.

Start the backend:

```bash
npm run dev
```

## Frontend setup

Open another terminal:

```bash
cd frontend
npm install
npm run dev
```

The frontend uses `http://localhost:5000/api` by default. Override it with `VITE_API_URL` if needed. `VITE_SOCKET_URL` can override the Socket.IO server URL.

## Features

- Skill discovery, exchange requests, sessions, reviews and profiles
- Accepted skill-exchange chat (legacy `/api/chat`)
- Direct messaging, message requests, private groups and public skill communities
- Personalized learning roadmaps with optional AI generation and built-in fallback
- Skill assessments and learning rewards/XP
- Light/dark theme and responsive layouts

See [ENHANCEMENTS_2_TO_5.md](./ENHANCEMENTS_2_TO_5.md) for the added APIs and implementation boundaries.

## Security notes

Never commit or share `.env` files. The delivered ZIP omits environment files and dependency folders. Use your own database credentials and secrets.
