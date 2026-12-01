/*
 * Copyright (C) 2026 Linagora
 *
 * This program is free software: you can redistribute it and/or modify it under the terms of the GNU Affero General
 * Public License as published by the Free Software Foundation, either version 3 of the License, or (at your option)
 * any later version, provided you comply with the Additional Terms applicable for LinOpenFactory software by
 * LINAGORA pursuant to Section 7 of the GNU Affero General Public License, subsections (b), (c), and (e), pursuant to
 * which these Appropriate Legal Notices must notably (i) retain the display of the "LinOpenFactory™" trademark/logo at the top
 * of the interface window, the display of the “You are using the Open Source and free version of LinOpenFactory™, powered by
 * Linagora © 2009–2026. Contribute to LinOpenFactory R&D by subscribing to an Enterprise offer!” infobox and in the e-mails
 * sent with the Program, notice appended to any type of outbound messages (e.g. e-mail and meeting requests) as well
 * as in the LinOpenFactory user interface, (ii) retain all hypertext links between LinOpenFactory
 * and https://linid.org/, as well as between LINAGORA and LINAGORA.com, and (iii) refrain from infringing LINAGORA
 * intellectual property rights over its trademarks and commercial brands. Other Additional Terms apply, see
 * <http://www.linagora.com/licenses/> for more details.
 *
 * This program is distributed in the hope that it will be useful, but WITHOUT ANY WARRANTY; without even the implied
 * warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the GNU Affero General Public License for more
 * details.
 *
 * You should have received a copy of the GNU Affero General Public License and its applicable Additional Terms for
 * LinOpenFactory along with this program. If not, see <http://www.gnu.org/licenses/> for the GNU Affero
 * General Public License version 3 and <http://www.linagora.com/licenses/> for the Additional Terms applicable to the
 * LinOpenFactory software.
 */

import type { LinPulsarAttributeConfiguration } from '../types/linPulsarConfiguration';

/**
 * The value types `convertValue` converts, named like the backend types (`DynamicEntityMapperImpl.resolveClass`) and
 * matched case-insensitively (`Integer`, `LONG`). Any other type, such as `String`, keeps the value as it is.
 */
export type LinPulsarValueType =
  'integer' | 'long' | 'float' | 'double' | 'boolean';

/**
 * Value types, keyed by the dot-notation path of the context value a template reads (e.g.
 * `{ 'entity.parentId': 'Long' }` for `'{{ entity.parentId }}'`).
 * Only the {@link LinPulsarValueType} names convert a value: `integer` and `long` give an integer, `float` and `double`
 * a number, `boolean` a boolean. Any other type, such as `String`, keeps the value as it is. An `integer` or a `long`
 * that JavaScript cannot represent exactly stays a string, but a `float` or a `double` is rounded like any JavaScript
 * number (`'9007199254740993'` gives `9007199254740992`): an identifier must be typed `Integer`, `Long` or `String`.
 */
export type LinPulsarValueTypes = Record<string, string | undefined>;

/** Matches a whole number written in decimal, such as `-12` (no `0x10`, `1e3` or `12.0`). */
const INTEGER = /^[+-]?\d+$/;

/** Matches a number written in decimal, such as `-12.5`, `.5` or `1e3` (no `0x10`, `Infinity` or `NaN`). */
const DECIMAL = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;

/**
 * Converts a string to a number, when it holds one written in decimal.
 * @param value - The string to convert.
 * @param integer - Whether the number must be an integer.
 * @returns The number, or `undefined` when the string does not hold a decimal number, or, for an integer, a whole
 * number that JavaScript represents exactly (from `-(2^53 - 1)` to `2^53 - 1`), so that a larger one is never rounded.
 */
function toNumber(value: string, integer: boolean): number | undefined {
  const trimmed = value.trim();

  if (!(integer ? INTEGER : DECIMAL).test(trimmed)) {
    return undefined;
  }

  const number = Number(trimmed);

  if (integer) {
    return Number.isSafeInteger(number) ? number : undefined;
  }
  return Number.isFinite(number) ? number : undefined;
}

/**
 * Converts a string to a boolean, when it holds one.
 * @param value - The string to convert.
 * @returns The boolean, or `undefined` when the string is neither `true` nor `false` (case-insensitively).
 */
function toBoolean(value: string): boolean | undefined {
  const lowered = value.trim().toLowerCase();

  if (lowered === 'true') {
    return true;
  }
  return lowered === 'false' ? false : undefined;
}

/** Converts a string to each value type, giving `undefined` when the string does not hold a value of the type. */
const CONVERTERS: Record<LinPulsarValueType, (value: string) => unknown> = {
  integer: (value) => toNumber(value, true),
  long: (value) => toNumber(value, true),
  float: (value) => toNumber(value, false),
  double: (value) => toNumber(value, false),
  boolean: toBoolean,
};

/**
 * Converts a string, such as the output of a Nunjucks template, to the given value type.
 * Only strings are converted: any other value is returned as-is. For a converted type, an empty (or blank) string
 * gives `null`, and a string that does not hold a value of the type is returned unchanged, for the API to reject it.
 * @param value - The value to convert.
 * @param type - The value type (see {@link LinPulsarValueType}), matched case-insensitively; `undefined` or any other
 * type keeps the value.
 * @returns The converted value.
 */
export function convertValue(
  value: unknown,
  type: string | undefined
): unknown {
  const name = type?.toLowerCase();
  const converter =
    name !== undefined && Object.hasOwn(CONVERTERS, name)
      ? CONVERTERS[name as LinPulsarValueType]
      : undefined;

  if (typeof value !== 'string' || !converter) {
    return value;
  }
  if (value.trim() === '') {
    return null;
  }
  return converter(value) ?? value;
}

/**
 * Builds the value types of a list of attributes, such as the `formFields` of a form, from their `type`, keyed by the
 * path the templates read them at: the attribute name, under `prefix` when given (`'entity'` gives
 * `{ 'entity.parentId': 'Long' }`). The attributes without a type are left out, so that their values stay as they are.
 * @param fields - The attribute configurations.
 * @param prefix - The path of the attributes in the template context, such as `'entity'`.
 * @returns The value types, by dot-notation path.
 */
export function getFieldTypes(
  fields: Pick<LinPulsarAttributeConfiguration, 'name' | 'type'>[] | undefined,
  prefix?: string
): LinPulsarValueTypes {
  return Object.fromEntries(
    (fields ?? [])
      .filter(({ type }) => typeof type === 'string' && type !== '')
      .map(({ name, type }) => [prefix ? `${prefix}.${name}` : name, type])
  );
}
