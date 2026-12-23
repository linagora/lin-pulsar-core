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

import dayjs from 'dayjs';
import type { Dayjs } from 'dayjs';
import customParseFormat from 'dayjs/plugin/customParseFormat';
import utc from 'dayjs/plugin/utc';
import { useI18n } from 'vue-i18n';
import type { LinPulsarAttributeConfiguration } from '..';
import { formatPhone } from '../services/phoneMaskService';

dayjs.extend(customParseFormat);
dayjs.extend(utc);

/**
 * Matches the ISO 8601 date a string starts with, followed by its time when present (e.g. `2024-06-30` or
 * `2024-06-30T12:34:56`).
 */
const ISO_DATE_TIME_PREFIX = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2})?/;

/**
 * Checks that the ISO 8601 date and time a string starts with exist in the calendar. Since dayjs parses such
 * strings leniently and rolls an impossible date over (2026-02-30 becomes 2026-03-02), they are parsed strictly here.
 * A string that does not start with an ISO 8601 date is left to dayjs.
 * @param value - The string to check.
 * @returns `false` when the leading ISO 8601 date or time does not exist, `true` otherwise.
 */
function hasValidIsoDateTime(value: string): boolean {
  const match = ISO_DATE_TIME_PREFIX.exec(value);

  if (!match) {
    return true;
  }

  const format = match[1] ? 'YYYY-MM-DD[T]HH:mm:ss' : 'YYYY-MM-DD';

  return dayjs(match[0], format, true).isValid();
}

/**
 * Common mapper for data transformations.
 * @returns Functions to convert datas.
 */
export function useCommonMapper() {
  const { t, tm, rt } = useI18n();

  /**
   * Convert ISO date to date with local date time format.
   * @param value Date string in ISO format (e.g., "2024-06-30T12:34:56.789Z") to be converted to a human-readable
   *   format.
   * @param formatKey Format key to specify the desired date format from the i18n translations.
   * @returns Formatted date string according to the date format, or "" if the input is invalid or
   *   falsy.
   */
  const toDate = (value: unknown, formatKey: string): string => {
    if (!value) {
      return '';
    }
    const date = dayjs(value.toString());
    if (!date.isValid()) {
      return '';
    }
    return date.format(t(formatKey));
  };

  /**
   * Matches a strict ISO 8601 datetime string of the form `YYYY-MM-DDThh:mm:ss[.sss](Z|±hh:mm)`.
   * - `^\d{4}-\d{2}-\d{2}` — date part: four-digit year, two-digit month, two-digit day, separated by hyphens.
   * - `T\d{2}:\d{2}:\d{2}` — time part: two-digit hour, minute, and second, separated by colons, preceded by the literal
   *   `T`.
   * - `(\.\d+)?` — optional fractional seconds (one or more digits after a dot).
   * - `(Z|[+-]\d{2}:\d{2})$` — mandatory timezone: either the UTC designator `Z`, or a signed offset in `±hh:mm` form.
   */
  const ISO_REGEX =
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;

  /**
   * Convert a date string to an ISO 8601 string for API consumption. If the input matches the ISO 8601 datetime
   * pattern (detected via regex), its date and time are strictly validated and it is returned as-is, offset included.
   * If the input does not match the ISO pattern, strict parsing is applied using the locale format retrieved from the
   * `formatKey` (e.g., "DD/MM/YYYY") and the result is converted to a UTC ISO string.
   * @param value Date string to be converted to ISO format for API consumption. The value must either be a valid ISO
   *   8601 string, or match the format pattern retrieved from `formatKey`; strict parsing is enforced in
   *   both cases, so any value that does not exactly match the expected format or is semantically invalid will return
   *   an empty string.
   * @param formatKey Format key to specify the expected input date format from the i18n translations.
   * @returns The ISO 8601 input unchanged, the locale-formatted input as a UTC ISO 8601 string (e.g.,
   *   "2024-06-30T00:00:00.000Z"), or an empty string if the input is falsy, does not match the expected format, or
   *   represents an invalid date.
   */
  const toDateISO = (value: unknown, formatKey: string): string => {
    const v = value?.toString() || '';
    if (!v) {
      return '';
    }

    if (ISO_REGEX.test(v)) {
      return hasValidIsoDateTime(v) && dayjs(v).isValid() ? v : '';
    }

    const date = dayjs.utc(v, t(formatKey), true);
    return date.isValid() ? date.toISOString() : '';
  };

  /**
   * Formats a date value into a given output format.
   * @param date Date value to format. Typed as `unknown` since it typically comes from an untyped entity attribute.
   * @param outputFormat Desired output format (e.g., "DD/MM/YYYY").
   * @param inputFormat Optional format to strictly parse `date` against (e.g., "DD/MM/YYYY"). When omitted, `date`
   *   is parsed using dayjs's default, non-strict detection.
   * @returns Formatted date string, or "" if `date` is falsy or does not match the expected format.
   */
  const formatDate = (
    date: unknown,
    outputFormat: string,
    inputFormat?: string
  ): string => {
    const value = date?.toString();
    if (!value) {
      return '';
    }
    const parsed = inputFormat ? dayjs(value, inputFormat, true) : dayjs(value);
    return parsed.isValid() ? parsed.format(outputFormat) : '';
  };

  /**
   * Builds an empty record where every field in {@link fields} is initialised to `''`. Use this to seed a reactive
   * form object whose shape is driven by runtime configuration.
   * @param fields - Attribute definitions that describe the form fields.
   * @returns A plain object with one `''`-valued key per field name.
   */
  const toEmptyRecord = <T>(fields: LinPulsarAttributeConfiguration[]): T =>
    Object.fromEntries(fields.map((field) => [field.name, ''])) as unknown as T;

  /**
   * Parses a date value into a {@link Dayjs} object. Returns null when the input is falsy, cannot be parsed
   * by dayjs, or starts with an ISO 8601 date or time that does not exist in the calendar.
   * @param value Date value to parse (typically an ISO 8601 string from the API).
   * @returns A Dayjs object, or null when the input is invalid or absent.
   */
  const toDayJs = (value: unknown): Dayjs | null => {
    const v = value?.toString() || '';
    if (v === '') {
      return null;
    }
    const date = dayjs(v);
    return hasValidIsoDateTime(v) && date.isValid() ? date : null;
  };

  /**
   * Reads phone masks from the i18n translations (see `formatPhone` for their syntax).
   * @param formatKey Key of an i18n message holding one mask or a list of masks. A mask cannot contain `{`, `}`, `@` or
   *   `|`, which vue-i18n reads as message syntax.
   * @returns The masks, in the order of the message. Like any missing translation, an unknown key is returned as is, so
   *   it fits no number, and vue-i18n logs a warning in development.
   */
  const toPhoneMasks = (formatKey: string): string[] => {
    const message: unknown = tm(formatKey);

    if (Array.isArray(message)) {
      return message.map((mask) => rt(mask));
    }
    return [t(formatKey)];
  };

  /**
   * Formats a phone number with the first mask of the i18n translations that fits it whole.
   * @param value Phone number, however it is written (e.g., "0612345678" or "0033 6 12 34 56 78").
   * @param formatKey Key of the i18n message holding the masks (see {@link toPhoneMasks}).
   * @returns Formatted phone number, the value unchanged if no mask fits it, or "" if the value is not set.
   */
  const toPhone = (value: unknown, formatKey: string): string =>
    formatPhone(value, toPhoneMasks(formatKey)) ?? String(value ?? '');

  return {
    toDate,
    toDateISO,
    toEmptyRecord,
    toDayJs,
    formatDate,
    toPhoneMasks,
    toPhone,
  };
}
