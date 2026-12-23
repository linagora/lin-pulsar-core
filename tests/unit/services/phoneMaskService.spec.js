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

import { formatPhone, normalizePhone } from 'src/services/phoneMaskService';
import { describe, expect, it } from 'vitest';

describe('Test service: phoneMaskService', () => {
  const masks = ['0# ## ## ## ##', '+33 # ## ## ## ##', '+## ## ## ## ## ##'];

  describe('Test function: normalizePhone', () => {
    it('should keep the digits only', () => {
      expect(normalizePhone('06.12-34 56/78')).toBe('0612345678');
      expect(normalizePhone('\u00a006\u202f12')).toBe('0612');
      expect(normalizePhone(3949)).toBe('3949');
    });

    it('should keep a leading + only', () => {
      expect(normalizePhone('+33 6 12')).toBe('+33612');
      expect(normalizePhone(' (+33) 6 12')).toBe('+33612');
      expect(normalizePhone('+')).toBe('+');
      expect(normalizePhone('06+12')).toBe('0612');
      expect(normalizePhone('++33')).toBe('+33');
    });

    it('should drop (0)', () => {
      expect(normalizePhone('+33 (0)6 12')).toBe('+33612');
      expect(normalizePhone('0033(0)612')).toBe('+33612');
    });

    it('should write a leading 00 as +', () => {
      expect(normalizePhone('0033 6 12')).toBe('+33612');
      expect(normalizePhone('0 0 33')).toBe('+33');
      expect(normalizePhone('0600')).toBe('0600');
    });

    it('should return an empty string without digit nor +', () => {
      expect(normalizePhone('N/C')).toBe('');
      expect(normalizePhone('')).toBe('');
      expect(normalizePhone(null)).toBe('');
      expect(normalizePhone(undefined)).toBe('');
    });
  });

  describe('Test function: formatPhone', () => {
    it('should format a number with the first mask that fits it whole', () => {
      expect(formatPhone('06.12.34.56.78', masks)).toBe('06 12 34 56 78');
      expect(formatPhone('0033612345678', masks)).toBe('+33 6 12 34 56 78');
      expect(formatPhone('+491512345678', masks)).toBe('+49 15 12 34 56 78');
      expect(formatPhone('1234', ['##-##', '## ##'])).toBe('12-34');
    });

    it('should write every separator of the mask, up to its end', () => {
      expect(formatPhone('0123456789', ['(##) ####.####'])).toBe(
        '(01) 2345.6789'
      );
      expect(formatPhone('0123', ['[## ##]'])).toBe('[01 23]');
    });

    it('should return undefined when no mask fits the number whole', () => {
      expect(formatPhone('3949', masks)).toBeUndefined();
      expect(formatPhone('061234567', masks)).toBeUndefined();
      expect(formatPhone('06123456789', masks)).toBeUndefined();
      expect(formatPhone('1612345678', masks)).toBeUndefined();
      expect(formatPhone('0612345678', [])).toBeUndefined();
    });

    it('should not match a + with a #', () => {
      expect(formatPhone('+12', ['###'])).toBeUndefined();
    });

    it('should return undefined for a value without digit', () => {
      expect(formatPhone('N/C', ['', '--'])).toBeUndefined();
      expect(formatPhone('', ['', '--'])).toBeUndefined();
      expect(formatPhone(null, masks)).toBeUndefined();
      expect(formatPhone(undefined, masks)).toBeUndefined();
      expect(formatPhone('', masks, { partial: true })).toBeUndefined();
    });

    it('should format a number still being typed when partial', () => {
      const partial = { partial: true };

      expect(formatPhone('0', masks, partial)).toBe('0');
      expect(formatPhone('06', masks, partial)).toBe('06');
      expect(formatPhone('061', masks, partial)).toBe('06 1');
      expect(formatPhone('+', masks, partial)).toBe('+');
      expect(formatPhone('00', masks, partial)).toBe('+');
      expect(formatPhone('+33', masks, partial)).toBe('+33');
      expect(formatPhone('+336', masks, partial)).toBe('+33 6');
      expect(formatPhone('+491', masks, partial)).toBe('+49 1');
      expect(formatPhone('0612345678', masks, partial)).toBe('06 12 34 56 78');
    });

    it('should prefer a mask that fits whole to one the partial number starts', () => {
      const generalFirst = ['+## ## ## ## ## ##', '+33 # ## ## ## ##'];

      expect(formatPhone('+33612345678', generalFirst, { partial: true })).toBe(
        '+33 6 12 34 56 78'
      );
      expect(formatPhone('+3361234567', generalFirst, { partial: true })).toBe(
        '+33 61 23 45 67'
      );
    });

    it('should return undefined when no mask can hold the partial number', () => {
      expect(formatPhone('3949', masks, { partial: true })).toBeUndefined();
      expect(
        formatPhone('06123456789', masks, { partial: true })
      ).toBeUndefined();
    });
  });
});
