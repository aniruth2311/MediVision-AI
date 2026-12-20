# Security Specification — MediVision AI

1. **Default-Deny Rules**: Every collection in Firestore defaults to `allow read, write: if false;` unless explicitly matched and verified.
2. **Three-Role Integrity**: Exactly three canonical roles exist: `ADMIN`, `HEALTHCARE_PROFESSIONAL`, and `USER`. Legacy `researcher` roles are retired and safely migrated to `USER`. No client may self-assign `ADMIN` or `HEALTHCARE_PROFESSIONAL` on creation or escalate `role` / `status` during updates.
3. **Professional Approval Gate**: Healthcare professional self-registrations are created in `pending_approval` status and cannot sign in until approved by an `ADMIN`.
4. **Administrator-Only Datasets**: Dataset registry records and model training details are strictly restricted to `ADMIN` accounts on both Express APIs and Firestore rules.
5. **PII Isolation**: Private contact info, medical profile details, and clinician license fields live under `/users/{userId}/private/{docId}` with `allow list: if false;` and owner/admin `get` checks.
6. **Password & Token Hygiene**: Passwords are hashed server-side using salted `scrypt`. Never store plaintext passwords or API keys in client code or Firestore. Session bearer tokens remain in React memory only and are revoked on logout and account suspension.
7. **Immutable Audit Logs**: `activity_logs` record sign-in, sign-out, registration, profile changes, permission updates, and administrative actions with server-assigned timestamps. Updates and deletes are blocked.
8. **No Raw Medical Images Stored**: Medical image inspection stores metadata and client-calculated quality metrics only—never raw image binaries inside Firestore.
