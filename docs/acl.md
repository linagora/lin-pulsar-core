# 🔐 Access Control Lists (ACL)

This document explains how to show only the pages, zones and actions the current user is allowed to use.

ACLs are evaluated by the front-end only, from the data it holds about the user (token roles, user attributes) and
from the entity displayed. They are a usability feature: the backend must still enforce the rights, since hiding an
element does not prevent calling the API.

---

## 1. Rule format

An ACL rule is an array: the name of a registered ACL function, followed by its arguments.

```json
["canManageGroup", "{{ entity.id }}"]
```

- **First element:** name of a registered ACL function. A `!` prefix negates its result:
  `["!canManageGroup", "{{ entity.id }}"]`.
- **Following elements:** arguments, rendered as Nunjucks templates with `{ entity, user }` when the element is
  displayed. Arguments are always strings: functions compare strings or convert them.
- **Context:** the function also receives `{ user, entity }` as first parameter, so it can read the entity without
  arguments: `["canEditAccount"]`.
- **Empty rule (`[]`) or no rule:** the element is not restricted.
- **Unknown function:** the element is hidden, even with a `!` prefix, and an error is logged in the console.
- **Function throwing an error, or not returning a boolean** (such as an `async` function, which returns a Promise):
  the element is hidden, even with a `!` prefix, and `[LinPulsar Core] ACL function failed: <name>` is logged in the
  console with the error.
- **Argument that cannot be rendered** (Nunjucks syntax error): the error is not caught, so that the configuration gets
  fixed.

`user` is `useLinPulsarUserStore().user`, attributes included (see
[User attributes](./types-and-interfaces.md#user-attributes)). `entity` is the entity the element is displayed for, or
an empty object when there is none.

ACL functions must be **synchronous**, return a boolean, and only read the user and the entity: they run at each
rendering.

---

## 2. Where an ACL can be set

| Level                        | Field                                                | Form                  | Evaluated with                          |
| ---------------------------- | ---------------------------------------------------- | --------------------- | --------------------------------------- |
| Root of a module             | `acl` next to `instanceId`                           | rule                  | no entity                               |
| Zone entry                   | `acl` next to `zone` and `plugin` / `component`      | rule                  | the `entity` given to the zone renderer |
| Component (lin-pulsar based) | `props.acl` (or `options.acl` for the generic pages) | rule or rule per type | the entity of the component             |
| Form field                   | `acl` of the attribute configuration                 | rule                  | the entity of the form                  |

### 2.1 Root of a module

The rule gives access to the pages of the module and to its navigation menu item:

```json
{
  "instanceId": "moduleGroupsPage",
  "acl": ["canAccessGroupTab"],
  "options": { "addNavigationMenu": true }
}
```

- The rule is set in the `meta.acl` of every route of the module, **without being rendered** at startup: its
  arguments are rendered with `{ user, entity }` when it is evaluated.
- A route guard, installed by `linPulsarModuleFederation.init()`, refuses a route when the `meta.acl` of one of its
  matched records is refused, and redirects the user (see [Redirection](#4-redirection)).
- `createModulePageLifecycle` copies the rule into the `acl` of the navigation menu item of the module, so that the
  menu can hide it.
- The rule is evaluated **without entity**: a details page cannot check its entity at this level. Use the ACL of the
  page component instead (`view` type of `GenericDetailsPage` in lin-pulsar).

### 2.2 Zone entry

The rule decides whether the entry is rendered. `LinPulsarZoneRenderer` evaluates it with its `entity` prop, for
example the entity of a details page, or the row of a table for its row actions, and renders its default slot when
every entry is refused. The entries are evaluated again when the entity changes.

```json
{
  "zone": "moduleGroupDetailsPage.content.after",
  "plugin": "LinPulsar/GenericEditableTableCard",
  "acl": ["canSeeGroup", "{{ entity.id }}"]
}
```

The rule of a zone entry does not apply to the entries of the zones rendered by its component: each entry carries its
own rule.

To show or hide the container of a zone, use `hasAllowedZoneEntries(zone, entity)` of `useLinPulsarZoneStore`: it
returns `true` only when one entry of the zone is allowed, whereas `hasZoneEntries(zone)` also counts the refused
entries.

### 2.3 Component

A component without actions (button, field, link) takes a rule, deciding whether it is displayed.

A component with actions takes either a rule, applied to all its actions, or an object whose keys are its **ACL
types** (listed in the documentation of each lin-pulsar component):

```json
"acl": {
  "default": ["canManageGroup", "{{ entity.id }}"],
  "delete": ["hasGlobalRole", "GROUPS_ADMIN"]
}
```

| Key of the type       | Rule applied to the type |
| --------------------- | ------------------------ |
| set, non-empty rule   | that rule                |
| set to `[]`           | no restriction           |
| not set, with default | the `default` rule       |
| not set, no default   | no restriction           |

Keys that are not ACL types of the component are ignored. The array form and `default` only apply to the actions of a
component, never to its display, which is set by the `acl` of its zone entry or by its parent component.

`resolveAcl(acl, type)` returns the rule applying to a type.

### 2.4 Form field

A form field is not rendered through a zone: its rule is the `acl` of its attribute configuration
(`LinPulsarAttributeConfiguration`), evaluated with the entity of the form. The field components of lin-pulsar do not
render the field when it is refused.

```json
{
  "name": "login",
  "type": "String",
  "required": true,
  "hasValidations": false,
  "input": "Text",
  "inputSettings": {},
  "acl": ["hasRole", "ADMIN"]
}
```

---

## 3. Registering ACL functions

The host registers its ACL functions at boot, before `linPulsarModuleFederation.init()`:

```ts
import type { AclFunction } from '@linagora/lin-pulsar-core';
import {
  registerAclFallbackRedirect,
  registerAclFunctions,
} from '@linagora/lin-pulsar-core';

const canManageGroup: AclFunction = ({ user }, id) =>
  (user.attributes.permissions as { groupIds: string[] }).groupIds.includes(id);

registerAclFunctions({ canManageGroup });
```

- **`hasRole`** is registered by default. It allows the users holding at least one of the given roles of their token:
  `["hasRole", "ADMIN", "AUDITOR"]`.
- Registering an already known name, `hasRole` included, overrides it and logs a warning.
- `getAclFunction(name)` returns a registered function, or `undefined`.

### 3.1 ACL file

A host configured only at runtime, such as the generic `lin-open-factory-ui` image, cannot have project ACL functions
built into it. It can load them from an ACL file instead, through the `aclFile` option of
`linPulsarModuleFederation.init()`:

```ts
await linPulsarModuleFederation.init({
  router,
  remotes: appConfig.remotes,
  modules: appConfig.modules,
  aclFile: appConfig.aclFile, // e.g. '/acl.js'
});
```

The ACL file is a plain JavaScript module, served next to the module configuration files and loaded with a dynamic
`import()`. It imports nothing, since it cannot resolve `@linagora/lin-pulsar-core` in the browser: its default export
is an `AclFile`, holding only plain objects and functions.

```js
// acl.js
export default {
  // Optional: runs once at startup. The returned object is merged into the user attributes.
  async setup({ user, httpClient }) {
    const { data } = await httpClient.get('/me/permissions');
    return { permissions: data };
  },
  // Required: the ACL functions, same contract as `AclFunction`.
  functions: {
    isSuperAdmin: ({ user }) => user.attributes.permissions.superAdmin === true,
    canManageGroup: ({ user }, id) =>
      user.attributes.permissions.groupIds.includes(id),
  },
};
```

- **URL:** resolved against the page, like the module configuration files: an absolute path (`/acl.js`), a relative
  path (`acl.js`, `./acl.js`) or a full URL.
- **`setup`:** optional. It receives `{ user, httpClient }`: `useLinPulsarUserStore().user` and the shared HTTP client.
  The object it returns, or resolves to, is merged into the user attributes with `setUserAttributes`.
- **When:** the file is loaded in parallel with the module configuration files, and `init()` waits for it before the
  module lifecycle phases. Its attributes and functions are therefore available before any module route is added.
  Call `init()` after the user is set in the store (`setUserFromClaims`): setting a user with another `sub` afterwards
  resets the user attributes, those of `setup` included.
- **`functions`:** registered with `registerAclFunctions`, so they can be used in every `acl` field. A name that is
  already registered, `hasRole` included, is overridden, with a warning.
- **Errors:** when the file fails to load, has no `functions` object, or its `setup` rejects,
  `[LinPulsar Core] Failed to load ACL file: <file>` is logged with the error, and the application start goes on. None
  of the functions of the file are registered: the elements that use them are hidden, as for any unknown function. A
  function of the file that throws an error or does not return a boolean when a rule is evaluated hides its element, as
  any function (see [Rule format](#1-rule-format)).

> ⚠️ The ACL file runs as trusted code, with the privileges of the application: it can call the API with the HTTP
> client and read the user data. Serve it from the same origin as the application, and never take its URL from a value
> a user can control.

---

## 4. Redirection

When access is refused (route guard, or a page refusing its entity), the user is redirected to the route returned by
`resolveRedirect()`:

1. the path of the first item of the main navigation menu allowed for the user;
2. otherwise, the fallback redirect registered with `registerAclFallbackRedirect`, `/` by default. It is a route, or a
   function computing it from the current user:

```ts
registerAclFallbackRedirect((user) => `/accounts/${user.attributes.accountId}`);
```

The route guard cancels the navigation, and logs an error, when the redirection target is refused too or is the
refused route itself. It does not follow the `redirect` of a route record: a redirection target that is a redirect
record leading back to a refused route, such as `{ path: '/', redirect: '/accounts' }` with `/accounts` refused,
causes a redirection loop. The redirection target must be a page.

---

## 5. Evaluating ACLs in a component

```ts
import { useLinPulsarAcl } from '@linagora/lin-pulsar-core';

const { isAllowed, isActionAllowed, resolveRedirect } = useLinPulsarAcl();

isAllowed(['canSeeGroup', '{{ entity.id }}'], group); // rule
isActionAllowed(props.acl, 'delete', props.entity); // rule of the "delete" type
router.replace(resolveRedirect()); // landing route of the user
```

The stores and the Nunjucks environment are only read when a rule is evaluated: a rule without argument does not need
the Nunjucks environment.

---

## 6. API summary

| Export                                                                       | Kind       | Description                                                    |
| ---------------------------------------------------------------------------- | ---------- | -------------------------------------------------------------- |
| `useLinPulsarAcl`                                                            | composable | `isAllowed`, `isActionAllowed`, `resolveRedirect`              |
| `registerAclFunctions`                                                       | service    | Registers ACL functions by name                                |
| `getAclFunction`                                                             | service    | Returns a registered ACL function                              |
| `registerAclFallbackRedirect`                                                | service    | Sets the fallback redirect, `/` by default                     |
| `getAclFallbackRedirect`                                                     | service    | Returns the fallback redirect                                  |
| `resolveAcl`                                                                 | service    | Returns the rule of an ACL type from a rule or a rule per type |
| `aclFile` option of `linPulsarModuleFederation.init()`                       | option     | Loads an ACL file at startup                                   |
| `AclRule`, `AclMap`, `AclConfig`, `AclContext`, `AclFunction`, `AclRedirect` | types      | See [Rule format](#1-rule-format)                              |
| `AclFile`                                                                    | type       | See [ACL file](#31-acl-file)                                   |
