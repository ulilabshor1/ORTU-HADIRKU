# Security Specification — HADIRKU Orang Tua (Firestore)

## 1. Data Invariants
1. Every document under `/users/{userId}` and its subcollections (`students`, `attendance`, `leaveRequests`, `messages`) must carry `ownerId == request.auth.uid == userId`.
2. Users must have `request.auth.token.email_verified == true` for write operations (standard Google Sign-In guarantees verified emails).
3. No unauthenticated user may read or write any collection.
4. No user may read, list, create, update, or delete another user's profile or child records.
5. `ownerId` and `createdAt` are immutable after creation; `createdAt` on create and `updatedAt` on create/update must equal `request.time`.
6. Every document ID path variable must satisfy `isValidId()` (`<= 128` chars, `^[a-zA-Z0-9_\-]+$`).
7. Strict key allowlists (`hasAll` + `hasOnly` on create, `affectedKeys().hasOnly(...)` on update) block shadow/ghost fields.
8. Every string field enforces strict `.size()` limits matching `firebase-blueprint.json`; no base64 binary attachments are stored in Firestore.

## 2. Dirty Dozen Attack Payloads (All Must Return `PERMISSION_DENIED`)
1. **Cross-user read**: Authenticated User B calls `get(/users/userA/students/s1)`.
2. **Cross-user list**: Authenticated User B queries `collection('users/userA/attendance')`.
3. **Owner spoofing on create**: User A creates `/users/userA/students/s1` with `ownerId: "userB"`.
4. **Shadow field on create**: User A creates `/users/userA` with extra field `isAdmin: true`.
5. **Shadow field on update**: User A updates `/users/userA` adding `role: "operator"`.
6. **Client-forged timestamp**: User A creates `/users/userA/leaveRequests/l1` with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time`.
7. **Immutable field mutation**: User A updates `/users/userA/messages/m1` changing `ownerId` or `createdAt`.
8. **ID poisoning**: User A writes to `/users/userA/students/` + `'a'.repeat(300)`.
9. **String overflow (value poisoning)**: User A writes `message` of 5,000 chars to `/users/userA/messages/m1`.
10. **Invalid enum status**: User A creates `/users/userA/attendance/a1` with `status: "SuperAdmin"`.
11. **Unverified email write**: Token has `email_verified: false` attempting `setDoc` on `/users/userA`.
12. **Terminal leave overwrite**: User A tries to change a `leaveRequest` whose existing `status` is `'Approved'` back to `'Pending'`.
