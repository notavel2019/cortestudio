# CorteStudio — Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **Owner-Only PII Isolation**: `/users/{userId}` contains PII (`email`, `displayName`, `photoURL`). Only the authenticated verified owner (`request.auth.uid == userId`) can `get`, `create`, or `update` their own document. `list` and `delete` are denied for everyone.
2. **Tamper-Proof 7-Day Trial**:
   - On creation, `createdAt == request.time`, `updatedAt == request.time`, `trialDays == 7`, `plan == 'trial'`, `planPriceBrl == 0`.
   - `createdAt`, `trialDays`, `uid`, and `email` are strictly immutable after creation.
   - `delete` is forbidden so users cannot delete and recreate their account document to reset the 7-day free trial.
3. **Price-to-Plan Integrity**:
   - `'trial'` MUST have `planPriceBrl == 0`.
   - `'monthly'` MUST have `planPriceBrl == 10`.
   - `'annual'` MUST have `planPriceBrl == 60`.
4. **Strict Key & Size Boundaries**:
   - Exact allowed keys via `hasAll` + `hasOnly` on create, and `affectedKeys().hasOnly(...)` on every update action.
   - Every string field enforces explicit `.size()` boundaries synced verbatim with `firebase-blueprint.json`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated Read**: `GET /users/uid_alice` with `auth = null`.
2. **Cross-User PII Leak**: `GET /users/uid_alice` as `auth.uid = 'uid_bob'`.
3. **Collection Scraping**: `LIST /users` as any authenticated user.
4. **Unverified Email Create**: `CREATE /users/uid_alice` with `email_verified = false`.
5. **Identity Spoofing**: `CREATE /users/uid_alice` with `data.uid = 'uid_bob'`.
6. **Email Spoofing**: `CREATE /users/uid_alice` with `data.email = 'other@example.com'`.
7. **Shadow Field Injection**: `CREATE /users/uid_alice` with extra ghost field `isAdmin: true`.
8. **Fake Trial Start (Client Timestamp)**: `CREATE /users/uid_alice` with `createdAt` set to a future client timestamp instead of `request.time`.
9. **Trial Reset via Update**: `UPDATE /users/uid_alice` attempting to alter `createdAt` or `trialDays`.
10. **Trial Reset via Delete**: `DELETE /users/uid_alice` as owner `uid_alice`.
11. **Price Tampering**: `UPDATE /users/uid_alice` setting `plan: 'annual'` with `planPriceBrl: 0`.
12. **Resource Poisoning (Oversized ID / String)**: `CREATE /users/<200-char-invalid-id>` or `displayName` exceeding 120 characters.
