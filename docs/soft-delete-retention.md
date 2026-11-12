# Deleted records and retention

Existing user-facing Delete actions move records to Deleted for six calendar months. The deadline is calculated from the UTC deletion time; a date that does not exist in the target month is clamped to that month's last day. Active, Inactive, Cancelled, and Deleted are separate states.

Affected records are agencies, branches, team members, buses, drivers, operators, routes, stops, trips, custom roles, trip drafts, user documents, and in-app notifications. Related operational rows deleted in the same action share a deletion group. Restoring a parent restores only rows in that group. All affected lists default to active records and provide Active, Deleted, and All filters. Restore is denied after the deadline or if a required parent is still deleted. Existing unique identifiers remain reserved during the restore window.

The API purge worker starts with the server and runs hourly. It processes bounded batches until caught up and is safe to retry. Expired unreferenced records are physically removed. Records still needed by booking, finance, or audit history become nonrestorable stubs with editable profile data removed. The worker writes a `SOFT_DELETE_PURGED` audit event for each processed record. Monitor API logs for `Soft delete purge failed` and alert on a growing backlog of records with `purgeAt` in the past and `purgedAt` null.

Internal expiry of credentials, holds, jobs, and device registrations is separate from this policy. Privacy erasure requests remain governed by their dedicated review process. Completed trip drafts are cleared as workflow cleanup; user-selected draft deletion uses the restore window.

Deploy the Prisma migrations before starting the updated API. The later `20261109070000_restore_soft_delete_purge_indexes` migration restores purge indexes dropped by a concurrently applied migration; retain the applied migration history. Verify the worker on a restored staging database before production rollout.
