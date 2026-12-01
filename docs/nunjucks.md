# useNunjucks

This document describes the `useNunjucks` composable, which exposes utility functions for rendering Nunjucks templates over the shared Nunjucks environment managed by `nunjucksService`.

---

## Overview

`useNunjucks` provides three functions:

| Function                        | Description                                                                           |
| ------------------------------- | ------------------------------------------------------------------------------------- |
| [`render`](#render)             | Recursively renders all string properties of a value as Nunjucks templates            |
| [`renderJson`](#renderjson)     | Recursively renders a JSON value, such as a request body, parsing its outputs as JSON |
| [`renderString`](#renderstring) | Renders a single template string, always returning a string                           |

### Prerequisites

`useNunjucks` delegates to the Nunjucks environment singleton initialized by `setNunjucksEnv`. That singleton must be set up **once** at application startup, before any call to `useNunjucks`:

```ts
import nunjucks from 'nunjucks';
import { setNunjucksEnv } from '@linagora/lin-pulsar-core';

const env = new nunjucks.Environment(null, { autoescape: true });
setNunjucksEnv(env);
```

> Calling `useNunjucks` before `setNunjucksEnv` throws:
> `[LinPulsar Core] Nunjucks environment is not initialized. Call setNunjucksEnv() first.`

### Security

XSS safety of the rendered output depends entirely on the Nunjucks environment provided by the caller:

- If rendered strings are injected into the DOM as raw HTML (e.g. via `v-html`), configure the environment with `autoescape: true`.
- A single dotted lookup resolving to a plain object or an array (see [`render`](#render)) returns that value as is: its strings are never escaped, whatever `autoescape`. `String(render('{{ entity.tags }}', ctx))` gives raw HTML for a tag holding HTML, so such a value must not be injected as raw HTML.
- **Template strings must be developer-controlled.** Passing user-supplied strings as template values is not supported and may introduce template injection risks.

---

## Usage

```ts
import { useNunjucks } from '@linagora/lin-pulsar-core';

const { render, renderJson, renderString } = useNunjucks();
```

---

## `render`

Recursively renders all string values within a structure (string, array, or plain object) as Nunjucks templates, using the provided context. Non-string values and non-plain objects are returned as-is.

A string that is a **single dotted lookup** resolving to a plain object or an array yields that value rather than a string. Everything else keeps its string form.

```ts
render<T>(value: T, context: Record<string, unknown>): RenderResult<T>
render<T>(value: T, context: Record<string, unknown>, types: LinPulsarValueTypes | undefined): TypedRenderResult<T>
```

`render` has two overloads:

- **Without `types`**, the rendered values stay strings (or the object or array a single lookup resolves to), and the return type is [`RenderResult<T>`](./types-and-interfaces.md#renderresult).
- **With `types`**, the outputs of the templates reading a typed path are converted to numbers, booleans or `null` (see [Typed values](#typed-values)), and the return type is [`TypedRenderResult<T>`](./types-and-interfaces.md#typedrenderresult). Passing `undefined` converts nothing but still returns `TypedRenderResult<T>`, so that an optional value, such as `getFieldTypes(props.formFields, 'entity')` or a prop, can be passed as-is; narrow the result before use.

### Parameters

| Parameter | Type                      | Required | Description                                                                                                     |
| --------- | ------------------------- | -------- | --------------------------------------------------------------------------------------------------------------- |
| `value`   | `T`                       | yes      | The value to process. Can be a string, array, plain object, or any other type.                                  |
| `context` | `Record<string, unknown>` | yes      | The Nunjucks template context. Variables declared here are available inside template strings.                   |
| `types`   | `LinPulsarValueTypes`     | no       | The value types, by dot-notation path of the context value a template reads. See [Typed values](#typed-values). |

### Returns

The processed value with the same shape as the input:

- **`string`** → a deep clone of the resolved plain object or array when the string is a single property lookup pointing to one (see below), otherwise the string rendered via `nunjucksEnv.renderString(value, context)`
- **`Array`** → new array with `render` applied recursively to each item
- **Plain object** (i.e. `Object.getPrototypeOf(value) === Object.prototype`) → new object with `render` applied recursively to each property value
- **Anything else** (`number`, `boolean`, `null`, `Date`, class instances, …) → returned unchanged

### When a string becomes an object or an array

If the whole string is a single property lookup — `{{ entity }}`, `{{ entity.details }}`, `{{ entity.details.nested }}` — and it resolves to a plain object or an array in the context, a deep clone of that value is returned (`structuredClone`). This is required because Nunjucks always returns a string and would coerce the object to `'[object Object]'` and the array to its items joined by commas (`'a,b'`).

> **Note.** The returned value is a fully independent copy — mutating it does not affect the context. A value `structuredClone` cannot clone, such as a nested function or a Vue proxy inside a `Map`, a `Set` or a class instance, is not resolved: the string is rendered by Nunjucks instead. Class instances are cloned as plain objects (their prototype is lost).

Every segment in the path must be an own property of a plain object. Class instances and arrays are not traversed. Vue `reactive()` proxies over plain objects are treated as plain objects and are traversed, and those over arrays are resolved as arrays. The Vue proxies and refs nested in the arrays and plain objects of the resolved value are unwrapped before it is cloned, and its cycles and shared references are kept. Everything else stays a string: templates with multiple expressions, filters, operators, function calls, bracket notation (`{{ entity['details'] }}`), lookups that resolve to anything other than a plain object or an array, and whitespace-control syntax (`{{- entity.details -}}`). Path segments named `__proto__`, `constructor` or `prototype` are never resolved.

> Because a template can yield an object or an array here, `render` is typed `string | Record<string, unknown> | unknown[]` for a string input. When a single value must be a string, use [`renderString`](#renderstring) instead.

### Typed values

Nunjucks always renders a string: `'{{ entity.parentId }}'` gives `'12'`, even when `parentId` is the number `12`. `types` gives the type of the context values, by the dot-notation path a template reads them at (`{ 'entity.parentId': 'Long' }`). Each template made of a **single lookup** of a typed path (`'{{ entity.parentId }}'`), wherever it is in `value` (a body key, a nested object, an array item), has its output converted with `convertValue`:

| Type                         | Result                                                     |
| ---------------------------- | ---------------------------------------------------------- |
| `Integer`, `Long`            | a whole number (`'12'` → `12`)                             |
| `Float`, `Double`            | a number (`'12.5'` → `12.5`)                               |
| `Boolean`                    | `true` or `false` (`'true'` → `true`)                      |
| `String`, any other, no type | the rendered string, unchanged (`'01000'` stays `'01000'`) |

The type names are the backend ones (`LinPulsarValueType`), matched case-insensitively: `long` or `LONG` convert like `Long`. Only numbers written in decimal are converted: `'0x10'`, `'0b11'` or `'Infinity'` are kept as strings, as are `'1e3'` and `'12.0'` for an `Integer` or a `Long`. An `Integer` or a `Long` beyond `Number.MAX_SAFE_INTEGER` (2^53 - 1) is kept as a string too, so that it is never rounded. A `Float` or a `Double` has no such guard: like any JavaScript number, a value beyond `Number.MAX_SAFE_INTEGER` or with more than 15 to 17 significant digits is rounded (`'9007199254740993'` gives `9007199254740992`). Type an identifier as `Integer` or `Long`, or keep it as a `String`, never as a `Float` or a `Double`.

For a converted type, an empty output gives `null`. An output that does not hold a value of the type (`'abc'` for `Integer`) is kept as a string, for the API to reject it. Only a single lookup is converted: an expression (`'{{ entity.parentId + 1 }}'`), a filter or a template mixing text (`'id {{ entity.parentId }}'`) stays a string, whatever `types`. A lookup resolved to a plain object or an array (`'{{ entity.address }}'`) is returned as-is: neither it nor the values inside it are converted.

With `types`, `render` returns a [`TypedRenderResult`](./types-and-interfaces.md#typedrenderresult): a string may also become a number, a boolean or `null`, so narrow it before use.

[`getFieldTypes`](./services.md#getfieldtypes) builds `types` from attribute configurations, such as the `formFields` of a form, using their `type`. Its `prefix` is the path of the attributes in the context (`'entity'` gives `entity.<name>`). A value that is not a form field can be typed by adding its path:

```ts
import { getFieldTypes, useNunjucks } from '@linagora/lin-pulsar-core';

const { render } = useNunjucks();
const formFields = [
  { name: 'libelle', type: 'String', input: 'Text' },
  { name: 'anahServiceId', type: 'Long', input: 'DynamicList' },
];

render(
  {
    libelle: '{{ entity.libelle }}',
    parentHierarchieId: '{{ entity.parentHierarchieId }}',
    servicesFonctions: [{ anahServiceId: '{{ entity.anahServiceId }}' }],
  },
  { entity: { libelle: 'Siège', parentHierarchieId: 12, anahServiceId: 42 } },
  {
    ...getFieldTypes(formFields, 'entity'),
    'entity.parentHierarchieId': 'Long',
  }
);
// → { libelle: 'Siège', parentHierarchieId: 12, servicesFonctions: [{ anahServiceId: 42 }] }
```

### Examples

```ts
const { render } = useNunjucks();

// String — rendered as a Nunjucks template
render('Hello {{ name }}!', { name: 'Alice' });
// → 'Hello Alice!'

// Single dotted lookup resolving to an object — a deep clone of the object is returned
const ctx = { entity: { details: { id: 7, tags: ['a'] } } };
render('{{ entity.details }}', ctx);
// → { id: 7, tags: ['a'] }

// Single dotted lookup resolving to an array — a deep clone of the array is returned
render('{{ entity.details.tags }}', ctx);
// → ['a']

// Bracket notation — falls back to a regular render
render("{{ entity['details'] }}", ctx); // → '[object Object]'

// Filter — stays a string, there is no JSON.parse step
render('{{ entity.details | dump | safe }}', ctx);
// → '{"id":7,"tags":["a"]}'

// Plain object — all string properties are rendered
render({ label: 'Hello {{ name }}!', count: 42 }, { name: 'Alice' });
// → { label: 'Hello Alice!', count: 42 }

// Nested structure — applied recursively
render({ items: ['{{ a }}', '{{ b }}'] }, { a: 'foo', b: 'bar' });
// → { items: ['foo', 'bar'] }

// Non-plain objects — returned as-is
const date = new Date('2026-06-15');
render(date, {}); // → the original Date instance, untouched

// Null — returned as-is
render(null, {}); // → null
```

---

## `renderJson`

Recursively renders a JSON value whose strings are Nunjucks templates, typically the body of a request. Each string is
rendered like with [`render`](#render), then its output is turned into JSON:

| Output                                         | Result            |
| ---------------------------------------------- | ----------------- |
| empty (`''`)                                   | `null`            |
| valid JSON (`3`, `true`, `null`, `[...]`, ...) | the parsed value  |
| anything else                                  | the string itself |

A single dotted lookup resolving to a plain object or an array returns that value, as with `render`. Non-string values are
returned as-is.

```ts
renderJson(value: unknown, context: Record<string, unknown>): unknown
```

```ts
const { renderJson } = useNunjucks();

renderJson(
  {
    suspensionPeriod: {
      start: '{{ form.start }}',
      end: '{{ form.end }}',
    },
    count: '{{ form.count }}',
    roles: '{{ form.roles }}', // a single dotted lookup keeps the array
    tags: '{{ form.tags | dump }}', // so does the dump filter, in any expression
    code: '{{ form.code | dump }}',
    label: 'Suspended by {{ user.name }}',
  },
  {
    form: {
      start: '2026-12-01T00:00:00+01:00',
      end: '',
      count: 3,
      roles: ['admin'],
      tags: ['a'],
      code: '0042',
    },
    user: { name: 'Alice' },
  }
);
// → {
//   suspensionPeriod: { start: '2026-12-01T00:00:00+01:00', end: null },
//   count: 3,
//   roles: ['admin'],
//   tags: ['a'],
//   code: '0042',
//   label: 'Suspended by Alice',
// }
```

- Use a single dotted lookup (`'{{ form.tags }}'`) on a value `structuredClone` can copy (no function), or the `dump` filter, to send an array or an object. An output holding `[object Object]` throws an error, also for a single lookup whose value holds a function: it falls back to the Nunjucks render.
- A string value that looks like JSON (`'42'`, `'true'`, `'1e5'`) is parsed. A long numeric identifier such as
  `'12345678901234567890'` even loses precision (`12345678901234567000`). Use the `dump` filter
  (`'{{ form.code | dump }}'`) for any string field that may hold such a value, to keep it a string.
- The output is never HTML-escaped, even when the environment sets `autoescape`.

---

## `renderString`

Renders a single template string, always returning a `string`. It is the plain Nunjucks behavior: unlike [`render`](#render), a single dotted lookup resolving to a plain object or an array is **not** short-circuited — it goes through Nunjucks like any other expression and comes out stringified.

```ts
renderString(template: string, context: Record<string, unknown>): string
```

### Parameters

| Parameter  | Type                      | Required | Description                                                                               |
| ---------- | ------------------------- | -------- | ----------------------------------------------------------------------------------------- |
| `template` | `string`                  | yes      | The template to render.                                                                   |
| `context`  | `Record<string, unknown>` | yes      | The Nunjucks template context. Variables declared here are available inside the template. |

### Returns

The template rendered via `nunjucksEnv.renderString(template, context)` — always a `string`.

### When to use it over `render`

Use `render` to process a **configuration tree** whose values legitimately have mixed types — a request body where one property must stay an object, for instance. Use `renderString` for a **single value that must be a string**: a URL, an i18n key, a CSS class, any property typed `string` by the API you hand it to.

The difference that matters is the return type. `render` on a string is typed `string | Record<string, unknown> | unknown[]`, so every caller that needs a string has to narrow or cast it, even when the object branch can never fire for that template. `renderString` returns `string` and removes that friction.

> `renderString` performs **no validation**. A template that would have resolved to an object under `render` renders as `'[object Object]'` here, silently, and one resolving to an array as its items joined by commas. Picking the right function is the whole contract.

### Examples

```ts
const { render, renderString } = useNunjucks();

const ctx = { entity: { id: 7, details: { a: 1 } } };

// Identical to `render` for anything that is not a bare lookup
renderString('/users/{{ entity.id }}', ctx);
// → '/users/7'

renderString('/users', ctx);
// → '/users'

// Here the two functions differ
render('{{ entity.details }}', ctx);
// → { a: 1 }        — the object itself
renderString('{{ entity.details }}', ctx);
// → '[object Object]' — stringified by Nunjucks
```

## Nunjucks Globals

The shared Nunjucks environment is initialized with custom global utility functions that can be used directly from any
Nunjucks template.

| Global                | Description                                                                   |
| --------------------- | ----------------------------------------------------------------------------- |
| [`hasItem`](#hasitem) | Checks whether an array contains an item matching a given attribute and value |

---

### `hasItem`

Checks whether an array contains an item with the given attribute value.

```
hasItem(
  array: Record <string, unknown> [] | null | undefined,
  attribute: string,
  value: unknown
): boolean

// Usage:
{{ hasItem(items, 'id', entity.id) }} // Display 'true' or 'false'
```
