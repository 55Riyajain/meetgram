# Security Specification & Payload-First TDD

## 1. Data Invariants
1. A `UserProfile` document at `/users/{userId}` can only be read or written by the verified owner (`request.auth.uid == userId`), and its `uid` field must match `userId`.
2. A `CustomAgent` at `/users/{userId}/agents/{agentId}` can only be accessed by its owner (`ownerId == request.auth.uid == userId`), with strict field length/enum validation and immutable `createdAt` and `ownerId`.
3. A `TrainingExample` at `/users/{userId}/trainingExamples/{exampleId}` can only be created/read/deleted by its owner (`ownerId == request.auth.uid == userId`).
4. A `Consultation` at `/users/{userId}/consultations/{consultationId}` is created in terminal `status: "completed"` once a meeting ends and cannot be mutated after completion (only read or deleted by its owner).
5. A `ConsultationMessage` at `/users/{userId}/consultations/{consultationId}/messages/{messageId}` requires the parent `Consultation` to exist (`exists(...)` or atomic batch `existsAfter(...)`) and belongs strictly to `userId`.

## 2. Dirty Dozen Adversarial Payloads
1. **Cross-Tenant Profile Read**: User B reads `/users/userA`. Expected: `PERMISSION_DENIED`.
2. **Profile UID Spoofing**: User A creates `/users/userA` with `{ uid: "userB" }`. Expected: `PERMISSION_DENIED`.
3. **Unverified Email Write**: User A with `email_verified: false` attempts to write `/users/userA`. Expected: `PERMISSION_DENIED`.
4. **Shadow Field Injection on Agent**: User A writes `/users/userA/agents/a1` with extra field `{ isAdmin: true }`. Expected: `PERMISSION_DENIED`.
5. **Oversized ID Poisoning**: User A writes `/users/userA/agents/<150-char-id>` or invalid characters `$bad!`. Expected: `PERMISSION_DENIED`.
6. **Domain Enum Bypass**: User A writes `/users/userA/agents/a1` with `{ domain: "superadmin" }`. Expected: `PERMISSION_DENIED`.
7. **Timestamp Forgery**: User A writes `createdAt` with a client-supplied timestamp instead of `request.time`. Expected: `PERMISSION_DENIED`.
8. **Immutable Owner Tampering**: User A updates `/users/userA/agents/a1` changing `ownerId` to `"userB"`. Expected: `PERMISSION_DENIED`.
9. **Unbounded Array Attack**: User A writes `consultations/c1` with 25 items in `keyFindings`. Expected: `PERMISSION_DENIED`.
10. **Terminal Consultation Mutation**: User A attempts to `update` `/users/userA/consultations/c1` after `status: "completed"`. Expected: `PERMISSION_DENIED`.
11. **Orphaned Transcript Message**: User A writes a message under a non-existent `consultationId`. Expected: `PERMISSION_DENIED`.
12. **Blanket List Query Scraping**: User B queries `/users/userA/consultations`. Expected: `PERMISSION_DENIED`.
