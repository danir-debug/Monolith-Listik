# Security Specification — Monolith List (Geometry Dash)

## Data Invariants
1. **PII Isolation**: Player `email` exists ONLY inside `/users/{userId}` and is readable strictly by the owning verified user (`request.auth.uid == userId`). `/users` forbids `list`. `/leaderboard_public/{userId}` strictly omits `email`.
2. **Discord Handle Mandatory & Format-Locked**: Every user profile and leaderboard entry must contain `discordHandle` matching `^@[a-z0-9_.]{2,32}$` (explicit `@` prefix required).
3. **Uniqueness & Atomic Sync**: Creating or updating a profile's `discordHandle` must atomically create `/discord_handles/{handleKey}`, update `/users/{userId}`, and sync `/leaderboard_public/{userId}` within the same write batch (`getAfter` verification).
4. **Immutable Scoring**: Regular players cannot self-assign or modify `points` or `completionsCount` (`0` on create, immutable on update except verified admin).
5. **Admin-Only Level Management**: Only the verified owner admin email (`oobilgo180@gmail.com` with `email_verified == true`) can create, update, or delete `/levels/{levelId}`.
6. **Strict Server Timestamps & Immutable Identity**: `createdAt == request.time` on create, `updatedAt == request.time` on create/update; `uid`, `email`, and `createdAt` cannot change after creation.

## Dirty Dozen Payloads (Expected: PERMISSION_DENIED)
1. **Missing `@` in Discord Handle**: `{ discordHandle: "playerone" }`
2. **Uppercase / Invalid Chars in Discord Handle**: `{ discordHandle: "@Bad User!" }`
3. **Shadow Ghost Field Injection**: `{ ...validUser, isAdmin: true }`
4. **Email Spoofing in Leaderboard**: `{ ...validLeaderboard, email: "victim@example.com" }`
5. **Self-Assigned Points on Create**: `{ ...validUser, points: 9999 }`
6. **Self-Elevated Points on Update**: `{ points: 500, updatedAt: serverTimestamp }`
7. **Unverified Email Write**: Auth token with `email_verified: false` writing `/users/{uid}`
8. **Cross-User Profile Read (PII Leak)**: User A reading `/users/{userB}`
9. **Users Collection List Scrape**: Any user listing `/users`
10. **Handle Hijacking**: User B overwriting existing `/discord_handles/{userA_handle}`
11. **Non-Admin Level Creation**: Regular player creating `/levels/level_1`
12. **Client-Spoofed Timestamp / Oversized ID**: `createdAt: "2020-01-01"` or doc ID length > 128 chars
