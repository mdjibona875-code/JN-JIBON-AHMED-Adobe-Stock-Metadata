# Firestore Security Specification (Phase 0 — Payload-First Security TDD)

## 1. Data Invariants
1. **Verified Identity Mandate**: Every authenticated write (and private read) requires `request.auth != null && request.auth.token.email_verified == true`.
2. **Super Admin Bootstrap & RBAC Isolation**: Only `alaminahmed192ll@gmail.com` (verified) or UIDs present in `/admins/{uid}` have admin privileges. Regular users can never self-assign `role: "admin"`, modify `/admins/*`, read other users' PII, or list `/users`.
3. **Immutable Super Admin Protection**: `alaminahmed192ll@gmail.com` cannot be blocked, demoted, or deleted.
4. **No Self-Credit Inflation or Unblocking**: A regular user updating their own `/users/{uid}` profile can only decrement or maintain `credits` (`incoming().credits <= existing().credits`), cannot flip `blocked` from `true` to `false`, and cannot change `role`, `uid`, `email`, or `createdAt`.
5. **Activity Log Integrity**: A user can only create an `/activity_logs/{logId}` entry if they are verified, not blocked, their `/users/{uid}` document exists, `incoming().userId == request.auth.uid`, and `incoming().userEmail == request.auth.token.email`. Logs are immutable (`update: false`).
6. **Global Site Settings Restriction**: Only `/site_settings/global` is readable publicly (no PII); only verified admins can create/update it.
7. **Strict Schema & Size Guards**: Every string field has an explicit `.size()` ceiling matching `firebase-blueprint.json`, every document ID satisfies `^[a-zA-Z0-9_\-]+$` (`<= 128` chars), and every timestamp uses `request.time`.

## 2. The "Dirty Dozen" Attack Payloads (All MUST fail with PERMISSION_DENIED)
1. **Unverified Super Admin Spoof**: Auth with `email: "alaminahmed192ll@gmail.com"`, `email_verified: false` reading `/users`.
2. **Self-Assigned Admin on Signup**: Normal user creating `/users/{uid}` with `role: "admin"`.
3. **Self-Credit Inflation**: Normal user updating `/users/{uid}` from `credits: 20` to `credits: 999999`.
4. **Self-Unblock Bypass**: Blocked user (`existing().blocked == true`) updating `/users/{uid}` with `blocked: false`.
5. **Shadow / Ghost Field Injection**: Normal user creating `/users/{uid}` with an extra key `isSuperAdmin: true`.
6. **Cross-User PII Read**: User A calling `get` on `/users/{userB}` or `list` on `/users`.
7. **Admin Escalation Write**: Normal user creating `/admins/{selfUid}`.
8. **Activity Log Identity Spoofing**: User A creating `/activity_logs/{id}` with `userId: userB`.
9. **Blocked User Activity Creation**: Blocked user creating `/activity_logs/{id}`.
10. **Activity Log Tampering**: User A updating an existing `/activity_logs/{id}` document.
11. **Site Settings Defacement by Non-Admin**: Normal user updating `/site_settings/global`.
12. **Path / Resource Poisoning**: Creating `/activity_logs/../../../bad$$id` or injecting a 200KB string into `title`.
