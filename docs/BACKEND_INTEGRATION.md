# Backend integration

Status: **waiting for the PACKLESS backend handover** (`docs/native-app-handover.md` in the Lovable project). No table names or schema are assumed here.

## Steps once the handover arrives

1. Review the schema, row-level security and roles in the handover. Confirm that drivers can only read their own records and authorised assignments.
2. Add `@supabase/supabase-js` and create `src/data/backendRepository.ts` implementing `Repository`.
   - Use only the public URL and anon key, from `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY`.
   - Store sessions in `expo-secure-store`.
3. Turn local storage into an outbox: each change becomes an event with its UUID, status `saved locally`, then `awaiting sync`, then `confirmed by server` or `needs attention`.
4. Server-side functions, not direct table writes, for:
   - accepting an assignment
   - custody transfer
   - handover completion

   Each must be idempotent on the event UUID.
5. Photos: upload to a private storage bucket, queued while offline.
6. Replace `demoOpportunities` with a backend `OpportunitySource`, matched to the driver's planned journey.
7. Test that a driver cannot see another driver's records, a customer address beyond their assignment, or an unauthorised return.

## Needs from outside the app

- **The Lovable backend:**
  - driver accounts and roles
  - tables and policies for journeys, evidence, assignments, custody events, assets and handovers
  - a storage bucket for photos
- **Credentials:**
  - the public anon key, which the founder adds as a GitHub secret or environment variable
  - Play signing secrets
- **Retailer agreements:** before any real return is collected or any refund status is shown.
