# Draft web-shell change (not applied)

For the web-shell team to raise. This remote does not edit web-shell. Source: workflow spec §4.3, LLD §8 and §15 items 3, 12 and 14.

## 1. `src/domain/rules/permissions.ts`: three workflow keys

`read:workflows` goes to every role (spec §4.3 "all"; the API admits any member). The two manage keys go to `tenant_admin` and `tenant_owner` only, because the Definition Service's `AdminRoles` refuse `tender_admin`. Do not put them in `TENDER_ADMIN`.

```diff
-const MEMBER: readonly Permission[] = ['read:tender', 'read:members']
+const MEMBER: readonly Permission[] = ['read:tender', 'read:members', 'read:workflows']
 ...
 const TENANT_ADMIN: readonly Permission[] = [
   ...TENDER_ADMIN,
   'manage:members',
   'manage:sso',
   'manage:delegation-policy',
   'read:audit',
+  'manage:workflows',
+  'manage:connector-credentials',
 ]
```

Check `ADMIN_PERMISSIONS` (it is `TENANT_OWNER` minus `TENDER_ADMIN`): the two manage keys would then count as admin grants and could show the Admin sidebar entry. `ADMIN_ENTRY` is `manage:members`, so the entry is unaffected, but `test/unit/platform-misc.test.tsx` should be re-run.

## 2. `config/remotes.local.json`: `ownerDomain`

```diff
-  "workflows": { "entry": "http://localhost:5005/remoteEntry.js", "version": "local", "ownerDomain": "portal" },
+  "workflows": { "entry": "http://localhost:5005/remoteEntry.js", "version": "local", "ownerDomain": "workflow" },
```

`workflow` is in the SDK's domain list. This remote's metric prefix is now `workflow_workflows_`.

## 3. Open question for product

LLD §15 item 14: confirm `read:workflows` for every role. The spec says all, and the remote follows it. The UI shows D-screens read-only to non-admins.
