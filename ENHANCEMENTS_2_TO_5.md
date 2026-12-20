# SkillOra Enhancements 2–5

This build retains the original skill-exchange workflow and adds:

1. **Messaging** — separate direct message requests, accept/reject with a seven-day rejection cooldown, persistent one-to-one conversations, group and community conversations, Socket.IO authentication/rooms, history pagination, read markers, reactions, 15-minute text editing, delete-for-me/delete-for-everyone, forwarding text, message search, per-user archive/mute, blocking, and reporting.
2. **Learning roadmaps** — user-owned roadmap records, optional OpenAI-compatible generation, deterministic built-in fallback, task progress, archive support and XP for completed tasks.
3. **Skill assessments** — server-held question bank, shuffled questions, one-time submissions, server-side scoring, 70% pass threshold and assessment history.
4. **Gamification** — idempotent XP ledger, session/assessment/roadmap XP, levels, threshold badges, recent activity and leaderboard.

## Messaging boundaries

- Existing `/api/chat` routes remain dedicated to accepted skill-exchange requests and are not replaced.
- New direct messaging is under `/api/messaging`.
- Private groups and public communities are under `/api/community`.
- Direct message requests require recipient acceptance. Rejected senders have a seven-day cooldown.
- Group and community messages are available only to active members. New members only see messages from their `joinedAt` timestamp onward.
- Group/community membership roles are `admin`, `moderator`, and `member`. Only admins can change roles; the last active admin cannot be removed or demoted.
- File/voice attachment schemas are reserved, but this build does not include a secure file-storage provider or malware scanning. Text messages are the supported message type.

## Main API routes (Bearer JWT required)

### Direct messaging
- `POST /api/messaging/requests` — `{ recipientId, initialMessage }`
- `GET /api/messaging/requests/received`
- `GET /api/messaging/requests/sent`
- `PATCH /api/messaging/requests/:requestId/respond` — `{ action: "accept" | "reject" }`
- `GET /api/messaging/conversations`
- `GET /api/messaging/conversations/:conversationId/messages?before=<messageId>`
- `POST /api/messaging/conversations/:conversationId/messages` — `{ body, clientMessageId?, replyTo? }`
- `GET /api/messaging/conversations/:conversationId/search?q=<term>`
- `PATCH /api/messaging/conversations/:conversationId/preferences` — `{ action: "archive" | "unarchive" | "mute" | "unmute" }`
- `PATCH /api/messaging/messages/:messageId` — `{ body }`
- `DELETE /api/messaging/messages/:messageId` — `{ mode: "me" | "everyone" }`
- `POST /api/messaging/messages/:messageId/reactions` — `{ emoji }`
- `POST /api/messaging/messages/:messageId/forward` — `{ conversationId }` (text only)
- `POST /api/messaging/blocks/:userId`, `DELETE /api/messaging/blocks/:userId`
- `POST /api/messaging/reports`
- `GET /api/notifications`, `PATCH /api/notifications/read-all`, `PATCH /api/notifications/:notificationId/read`

### Groups and communities
- `GET /api/community/groups`, `POST /api/community/groups`
- `POST /api/community/groups/:conversationId/members/:userId`
- `DELETE /api/community/groups/:conversationId/members/:userId`
- `PATCH /api/community/groups/:conversationId/roles/:userId`
- `GET /api/community/communities`, `GET /api/community/communities/mine`
- `POST /api/community/communities`, `POST /api/community/communities/:communityId/join`
- `GET /api/community/communities/:communityId/join-requests`
- `PATCH /api/community/communities/:communityId/join-requests/:requestId`
- `DELETE /api/community/communities/:communityId/members/:userId`
- `PATCH /api/community/communities/:communityId/roles/:userId`

### Roadmaps, assessments and rewards
- `GET /api/roadmaps`, `POST /api/roadmaps`
- `PATCH /api/roadmaps/:roadmapId/stages/:stageId/tasks/:taskId`
- `PATCH /api/roadmaps/:id/archive`
- `GET /api/assessments/skills`, `GET /api/assessments/mine`
- `POST /api/assessments/start`, `POST /api/assessments/:attemptId/submit`
- `GET /api/rewards/summary`, `GET /api/rewards/leaderboard`

## Reward rules

- Teaching session completed: 60 XP
- Learning session completed: 50 XP
- Passed assessment: 100 XP
- Roadmap task completed: 30 XP

XP source keys are unique to prevent duplicate awards when an event is retried. Cancelling a session does not award XP. Unchecking a roadmap task does not revoke XP already earned.

## Install and run

Backend:

```bash
cd backend
npm install
copy .env.example .env
npm run dev
```

Frontend:

```bash
cd frontend
npm install
npm run dev
```

Set `MONGO_URI` and a strong `JWT_SECRET` in `backend/.env`. SMTP credentials are needed only for email verification. `OPENAI_API_KEY` is optional; without it, roadmap generation uses built-in templates.
