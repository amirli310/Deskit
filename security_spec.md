# Security Specification — DeskKit Cloud Notes & Coder

## Data Invariants
1. Every document in `/notes/{noteId}`, `/codeFiles/{fileId}`, `/tasks/{taskId}`, and `/userPrefs/{userId}` belongs strictly to a single authenticated user (`ownerId == request.auth.uid`).
2. Writes require `request.auth != null && request.auth.token.email_verified == true`.
3. Every `allow list` rule evaluates `resource.data.ownerId == request.auth.uid` so unauthorized scraping is impossible even if the client is bypassed.
4. `ownerId` and `createdAt` are immutable after creation; `createdAt` and `updatedAt` must equal `request.time`.
5. All strings and arrays have explicit `.size()` bounds; unknown/shadow fields are rejected via `keys().hasOnly(...)` on create and `affectedKeys().hasOnly(...)` on update.

## Dirty Dozen Adversarial Payloads
1. Unauthenticated read or write to `/notes/{noteId}`.
2. Unverified email write (`email_verified: false`) to `/notes/{noteId}`.
3. Spoofed `ownerId` (`ownerId: "victim-uid"`) on create.
4. Shadow field (`isAdmin: true`) injected on create.
5. Oversized `noteId` (> 128 chars) or path-poisoning characters (`../etc`).
6. Oversized `title` (> 140 chars) or empty `title` (`""`).
7. Oversized `content` (> 50,000 chars on note, > 100,000 chars on codeFile).
8. Client-spoofed `createdAt` or `updatedAt` timestamp not equal to `request.time`.
9. Updating `ownerId` or `createdAt` on an existing note.
10. Invalid `language` enum (`"bash"`) on `/codeFiles/{fileId}`.
11. Unbounded `favorites` array (> 16 items) on `/userPrefs/{userId}`.
12. Cross-user `get`, `list`, `update`, or `delete` on another user's note/codeFile.
