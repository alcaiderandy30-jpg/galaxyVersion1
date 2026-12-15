# Security Specification & Payload-First TDD (`security_spec.md`)

## Phase 1: Collection Inventory & Master Source of Truth
- `/users/{userId}` (`UserProfile`): Private owner-only identity document storing PII (`email`, `displayName`, `photoUrl`).
- `/worlds/{worldId}` (`SavedWorld`): Saved Living World biosphere configurations & Gaia consciousness telemetry owned by a verified user (`ownerId`).

## Phase 2: Data Invariants
1. **Default-Deny Catch-All**: Any path outside `/users/{userId}` and `/worlds/{worldId}` (including `/test/connection`) MUST fail closed (`allow read, write: if false;`).
2. **Verified Identity & Anti-Spoofing**: All writes require `request.auth != null && request.auth.token.email_verified == true`.
3. **Owner-Only PII Isolation**: `/users/{userId}` MUST only allow `get`, `create`, and `update` when `request.auth.uid == userId`; `allow list` MUST be `false` to prevent user enumeration/scraping.
4. **Orphan Prevention (Global Consistency Invariant)**: Creating a `/worlds/{worldId}` document requires `exists(/databases/$(database)/documents/users/$(request.auth.uid))` so worlds cannot be orphaned without a registered user profile.
5. **Immutable Identity & Temporal Integrity**: `uid`, `ownerId`, and `createdAt` are immutable after creation. `createdAt` must equal `request.time` on create; `updatedAt` must equal `request.time` on create and update.
6. **Strict Schema & No Shadow Fields**: Both `create` and `update` call `isValidUserProfile(incoming())` or `isValidSavedWorld(incoming())` enforcing `keys().hasAll(...)` and `keys().hasOnly(...)` on top-level and nested maps (`controls`, `metrics`), bounded string lengths, regex-validated IDs (`^[a-zA-Z0-9_\\-]+$`), and numeric bounds.
7. **Secure List Queries**: `/worlds/{worldId}` `allow list` enforces `isSignedIn() && existing().ownerId == request.auth.uid`, rejecting unscoped list queries at the rule layer.

## The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Unauthenticated World Creation**: `auth = null` creating `/worlds/world_1` -> DENIED.
2. **Unverified Email Write**: `auth.token.email_verified = false` creating `/users/userA` or `/worlds/world_1` -> DENIED.
3. **User Profile PII Snooping (`get`)**: `userB` calling `get(/users/userA)` -> DENIED.
4. **User Directory Enumeration (`list`)**: `userA` calling `list(/users)` -> DENIED.
5. **Shadow / Ghost Field Injection (`create` & `update`)**: `userA` writing `{ ..., isAdmin: true, role: "admin" }` into `/users/userA` or `/worlds/world_1` -> DENIED by `keys().hasOnly(...)` and `affectedKeys().hasOnly(...)`.
6. **Identity Spoofing on Create**: `userA` creating `/worlds/world_2` with `ownerId: "userB"` -> DENIED.
7. **Orphaned World Creation**: `userA` creating `/worlds/world_3` before `/users/userA` exists -> DENIED by `exists(/users/userA)`.
8. **ID Poisoning / Path Traversal**: `userA` writing to `/worlds/bad$id!with*150chars...` -> DENIED by `isValidId(worldId)`.
9. **Client Timestamp Forgery**: `userA` creating `/worlds/world_4` with `createdAt = clientPastTime != request.time` -> DENIED.
10. **Immutable Field Mutation (`ownerId` / `createdAt`)**: `userA` updating `/worlds/world_1` to reassign `ownerId: "userB"` or mutate `createdAt` -> DENIED.
11. **Value Poisoning (Out-of-Bounds String/Number/Enum)**: `userA` updating `/worlds/world_1` with `name` of 500 chars, `biome: "lava-moon"`, or `controls.simSpeed: 99` -> DENIED by `isValidSavedWorld(incoming())`.
12. **Cross-Owner World List / Read / Delete**: `userB` listing `/worlds` without `where('ownerId', '==', 'userB')`, reading `/worlds/world_1` owned by `userA`, or deleting `/worlds/world_1` -> DENIED.
