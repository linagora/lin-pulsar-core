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

/** Matches the mask characters that take a character of the number; any other one is a separator. */
const MASK_SLOT = /[#\d+]/;

/**
 * Reduces a phone number to its digits and its leading `+`, so that it can be compared with a mask. `(0)` is dropped,
 * and a leading `00` is written `+`.
 * @param value - The phone number, however it is written.
 * @returns The normalized number (e.g. `+33612345678` for `0033 (0)6 12 34 56 78`), or an empty string when the value
 *   is not set or holds neither a digit nor a `+`.
 */
export function normalizePhone(value: unknown): string {
  return String(value ?? '')
    .replaceAll('(0)', '')
    .replace(/[^\d+]/g, '')
    .replace(/(?!^)\+/g, '')
    .replace(/^00/, '+');
}

/**
 * Writes a normalized number in a mask.
 * @param number - The normalized number.
 * @param mask - The mask.
 * @param partial - Whether the number may stop before the end of the mask.
 * @returns The formatted number, or `undefined` when the mask does not fit it.
 */
function applyMask(
  number: string,
  mask: string,
  partial: boolean
): string | undefined {
  let formatted = '';
  let index = 0;

  for (const slot of mask) {
    if (partial && index === number.length) {
      return formatted;
    }
    if (!MASK_SLOT.test(slot)) {
      formatted += slot;
      continue;
    }

    const character = number.charAt(index);

    if (slot === '#' ? !/\d/.test(character) : character !== slot) {
      return undefined;
    }
    formatted += character;
    index += 1;
  }

  return index === number.length ? formatted : undefined;
}

/**
 * Writes a normalized number in the first mask that fits it.
 * @param number - The normalized number.
 * @param masks - The masks, by order of preference.
 * @param partial - Whether the number may stop before the end of the mask.
 * @returns The formatted number, or `undefined` when no mask fits it.
 */
function applyFirstMask(
  number: string,
  masks: string[],
  partial: boolean
): string | undefined {
  for (const mask of masks) {
    const formatted = applyMask(number, mask, partial);

    if (formatted !== undefined) {
      return formatted;
    }
  }

  return undefined;
}

/**
 * Formats a phone number with the first mask that fits it whole. In a mask, `#` takes a digit, a digit or a `+` must
 * match the number, and any other character is a separator (e.g. `+33 # ## ## ## ##`).
 * @param value - The phone number, however it is written: it is normalized first (see {@link normalizePhone}).
 * @param masks - The masks, by order of preference. They are compared with the normalized number: `+33`, not `0033` nor
 *   `+33 (0)`.
 * @param options - The formatting options.
 * @param options.partial - Whether the number is still being typed. When no mask fits it whole, it is then formatted
 *   with the first mask it is the beginning of.
 * @returns The formatted number, or `undefined` when no mask fits it.
 */
export function formatPhone(
  value: unknown,
  masks: string[],
  {
    partial = false,
  }: {
    /** Whether the number is still being typed, `false` by default. */
    partial?: boolean;
  } = {}
): string | undefined {
  const number = normalizePhone(value);

  if (number === '') {
    return undefined;
  }

  const formatted = applyFirstMask(number, masks, false);

  if (formatted === undefined && partial) {
    return applyFirstMask(number, masks, true);
  }

  return formatted;
}
