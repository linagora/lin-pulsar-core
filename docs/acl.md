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
- **Unknown function:** the element is hidden, and an error is logged in the console.
- **Function throwing an error, or argument that cannot be rendered** (Nunjucks syntax error): the error is not
  caught, so that the configuration or the function gets fixed.

`user` is `useLinPulsarUserStore().user`, attributes included (see
[User attributes](./types-and-interfaces.md#user-attributes)). `entity` is the entity the element is displayed for, or
an empty object when there is none.

ACL functions must be **synchronous** and only read the user and the entity: they run at each rendering.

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
| `AclRule`, `AclMap`, `AclConfig`, `AclContext`, `AclFunction`, `AclRedirect` | types      | See [Rule format](#1-rule-format)                              |
