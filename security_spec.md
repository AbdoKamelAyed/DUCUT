# Firestore Security Architecture Specification (`security_spec.md`)

## 1. Data Invariants & Master Gate Relationships
1. **Default-Deny Baseline**: Every unspecified collection and subcollection is rejected (`allow read, write: if false;`).
2. **Owner & Verified-Email Gate**: Every write requires `request.auth != null && request.auth.token.email_verified == true`. Client documents (`/clients/{clientId}`) are strictly scoped to `resource.data.ownerId == request.auth.uid` (or a verified Admin in `/admins/{uid}` / bootstrap admin email `abdokamel200514@gmail.com`).
3. **Subcollection Master Gate**: Linked project records (`/clients/{clientId}/projects/{projectId}`) verify parent ownership via `get(/databases/$(database)/documents/clients/$(clientId)).data.ownerId == request.auth.uid`, ensuring immediate synchronous access revocation if the parent client changes or is deleted.
4. **Temporal & Field Immutability**: `ownerId`, `clientId`, and `createdAt` cannot be modified after creation. `createdAt` and `updatedAt` must equal server `request.time`.
5. **Terminal State Lock**: Client accounts marked `archived` and client projects marked `completed` or `archived` reject subsequent client mutations unless overridden by a verified admin.

## 2. Adversarial ("Dirty Dozen") Payloads Rejected by Rules
1. **Unauthenticated read/list** on `/clients` -> `PERMISSION_DENIED`.
2. **Unverified email write** (`email_verified: false`) attempting `create` on `/clients/{id}` -> `PERMISSION_DENIED`.
3. **Identity spoofing**: Creating `/clients/{id}` with `ownerId != request.auth.uid` -> `PERMISSION_DENIED`.
4. **Shadow field injection**: Sending unexpected key `{ isAdmin: true }` or `{ creditLimitOverride: 999999 }` on `create` or `update` -> `PERMISSION_DENIED` (`hasOnly` + `affectedKeys().hasOnly`).
5. **Oversized ID poisoning**: Writing document ID exceeding 128 chars or containing slashes/punctuation -> `PERMISSION_DENIED` (`isValidId`).
6. **Cross-tenant list query**: Querying `/clients` without `where('ownerId', '==', uid)` -> `PERMISSION_DENIED` (`resource.data.ownerId == request.auth.uid`).
7. **Orphaned subcollection write**: Creating `/clients/nonexistent/projects/p1` -> `PERMISSION_DENIED` (`get()` parent check).
8. **Foreign subcollection access**: Authenticated user B creating `/clients/userA_client/projects/p1` -> `PERMISSION_DENIED`.
9. **Client timestamp forgery**: Sending a past/future `createdAt` or `updatedAt != request.time` -> `PERMISSION_DENIED`.
10. **Immutable field tampering**: Changing `ownerId` or `createdAt` during `update` -> `PERMISSION_DENIED`.
11. **Terminal state mutation**: Updating a `status: 'archived'` client without admin privileges -> `PERMISSION_DENIED`.
12. **Self-assigned privilege escalation**: Creating `/users/{uid}` with `role: 'admin'` or writing `/admins/{uid}` -> `PERMISSION_DENIED`.
