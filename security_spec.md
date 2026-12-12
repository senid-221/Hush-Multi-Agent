# HUSH AI Firestore Security Specification

## 1. Data Invariants
1. User PII (`email`, `phone`, `cyberCafeName`, `district`) is stored strictly inside `/users/{userId}/private/{docId}` and never readable by other non-admin users.
2. On user profile registration (`/users/{userId}`), self-assigned privileges (`admin`, `super_admin`, `trainer`) are forbidden; new users start as `learner` or `cyber_cafe_worker` unless mutated by a verified admin.
3. Conversations (`/conversations/{conversationId}`), messages (`/conversations/{conversationId}/messages/{messageId}`), enrollments, learning progress, assessments, certificates, practice sessions, evaluations, file assets, and notifications are strictly owner-isolated (`userId == request.auth.uid`) or admin-accessible.
4. Message creation requires the parent `/conversations/{conversationId}` to exist and belong to `request.auth.uid` (Master Gate).
5. Practice evaluation creation requires the parent `/practice_sessions/{sessionId}` to exist and belong to `request.auth.uid` (Master Gate).
6. Audit logs (`/audit_logs/{logId}`) are append-only for signed-in users (`actorUid == request.auth.uid`) and readable only by verified admins; updates and deletes are unconditionally denied.
7. Terminal state locks: once an `Assessment`, `Certificate`, or `PracticeSession` reaches terminal `status == 'completed'` (or `passed`), client-side non-admin updates are rejected.
8. All timestamps (`createdAt`, `updatedAt`, `enrolledAt`, `issuedAt`) must equal `request.time`.
9. Every write validates `isVerifiedUser()` (`request.auth != null && request.auth.token.email_verified == true`), strict `isValidId()`, bounded string `.size()`, and strict `keys().hasAll(...)` / `keys().hasOnly(...)` / `affectedKeys().hasOnly(...)`.

## 2. "Dirty Dozen" Attack Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated read/write**: Read `/conversations/conv-1` with `request.auth == null`.
2. **Unverified email write**: Create `/conversations/conv-1` with `email_verified: false`.
3. **Self-assigned admin escalation**: Create `/users/u1` with `roleId: 'super_admin'`.
4. **Shadow role mutation**: Update `/users/u1` with `affectedKeys` containing `roleId`.
5. **Cross-user conversation hijack**: Create `/conversations/c2` with `userId: 'other-uid'`.
6. **Cross-user message injection**: Create `/conversations/c1/messages/m1` where parent conversation `userId` belongs to another user.
7. **PII blanket leak**: Read `/users/other-uid/private/info` as a non-admin signed-in user.
8. **Ghost field shadow write**: Create `/practice_sessions/p1` with extra key `isEvaluatedByAdmin: true`.
9. **ID poisoning**: Create `/conversations/` + 200-char ID or `/users/bad$id`.
10. **Forged client timestamp**: Create `/conversations/c1` with `createdAt` not equal to `request.time`.
11. **Terminal state tampering**: Update `/practice_sessions/p1` when `resource.data.status == 'completed'` as non-admin.
12. **Audit log tampering**: Update or delete `/audit_logs/log-1` even as admin.
