# Firestore Security Specification

## 1. Data Invariants
1. **Profile Ownership & PII Isolation**: A user profile at `/profiles/{userId}` can only be read, created, updated, or deleted by the verified authenticated user whose `request.auth.uid == userId`. Collection listing on `/profiles` is strictly forbidden.
2. **Immutable Identity Anchors**: `id` and `email` on `/profiles/{userId}` and `id` and `user_id` on `/transactions/{transactionId}` and `user_id` and `tool_id` on `/tools/{toolId}` are immutable after creation.
3. **Transaction Ownership & Numeric Integrity**: Every transaction must have `user_id == request.auth.uid`, a positive `amount` (`> 0` and `<= 1000000000`), a valid `type` (`'INCOME'` or `'EXPENSE'`), and bounded string fields matching `firebase-blueprint.json`.
4. **Strict Schema Enforcement**: No unknown or shadow fields (`isAdmin`, `role`, `isVerified`) are allowed on any document via `keys().hasAll(...) && keys().hasOnly(...)` on create and `affectedKeys().hasOnly(...)` on update.
5. **Query Enforcer**: `allow list` on `/transactions` and `/tools` explicitly requires `resource.data.user_id == request.auth.uid`, preventing cross-tenant scraping.

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated Profile Read**: `GET /profiles/user123` with `auth == null`.
2. **Cross-User Profile Read (PII Leak)**: `GET /profiles/victimUid` as `auth.uid == "attackerUid"`.
3. **Profile Listing (PII Enumeration)**: `LIST /profiles` as any authenticated user.
4. **Shadow Field Injection on Profile Create**: `CREATE /profiles/attackerUid` with `{ id: "attackerUid", ..., isAdmin: true }`.
5. **Unverified Email Write**: `CREATE /transactions/tx1` with `auth.token.email_verified == false`.
6. **Transaction Ownership Spoofing**: `CREATE /transactions/tx1` as `attackerUid` with `user_id: "victimUid"`.
7. **Negative / Zero Transaction Amount**: `CREATE /transactions/tx1` with `amount: -500`.
8. **Type Poisoning on Transaction Update**: `UPDATE /transactions/tx1` changing `amount` to `"1000"` (string instead of number) or `title` > 120 chars.
9. **Immutable Owner Reassignment**: `UPDATE /transactions/tx1` attempting to mutate `user_id` or `id`.
10. **Path ID Poisoning**: `CREATE /transactions/invalid$id@123` (fails `isValidId()` regex).
11. **Unscoped Collection List**: `LIST /transactions` without `where('user_id', '==', uid)`.
12. **Tool Payload Exhaustion**: `CREATE /tools/uid_tool1` with `data` containing an unbounded string > 2000 chars or list > 100 items.
