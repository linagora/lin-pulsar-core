import { convertValue, getFieldTypes } from 'src/services/valueTypeService.ts';
import { describe, expect, it } from 'vitest';

describe('Test service: valueTypeService', () => {
  describe('Test function: convertValue', () => {
    it('should convert a string to an integer', () => {
      expect(convertValue('12', 'Integer')).toBe(12);
      expect(convertValue(' -3 ', 'Integer')).toBe(-3);
      expect(convertValue('+4', 'Long')).toBe(4);
    });

    it('should convert a string to a number', () => {
      expect(convertValue('12.5', 'Double')).toBe(12.5);
      expect(convertValue('7', 'Float')).toBe(7);
      expect(convertValue('-0.25', 'Double')).toBe(-0.25);
      expect(convertValue('.5', 'Double')).toBe(0.5);
      expect(convertValue('1e3', 'Double')).toBe(1000);
    });

    it('should convert a string to a boolean', () => {
      expect(convertValue('true', 'Boolean')).toBe(true);
      expect(convertValue(' FALSE ', 'Boolean')).toBe(false);
    });

    it('should match the type names case-insensitively', () => {
      expect(convertValue('12', 'integer')).toBe(12);
      expect(convertValue('12', 'LONG')).toBe(12);
      expect(convertValue('12.5', 'double')).toBe(12.5);
      expect(convertValue('12.5', 'FLOAT')).toBe(12.5);
      expect(convertValue('true', 'boolean')).toBe(true);
    });

    it('should keep the value for a type the backend does not convert', () => {
      expect(convertValue('12', 'Number')).toBe('12');
      expect(convertValue('12', 'toString')).toBe('12');
      expect(convertValue('12', 'hasOwnProperty')).toBe('12');
    });

    it('should convert an empty or blank string to null for a converted type', () => {
      expect(convertValue('', 'Integer')).toBeNull();
      expect(convertValue('  ', 'Double')).toBeNull();
      expect(convertValue('', 'Boolean')).toBeNull();
    });

    it('should keep a string that does not hold a value of the type', () => {
      expect(convertValue('abc', 'Integer')).toBe('abc');
      expect(convertValue('12.5', 'Integer')).toBe('12.5');
      expect(convertValue('Infinity', 'Double')).toBe('Infinity');
      expect(convertValue('1e400', 'Double')).toBe('1e400');
      expect(convertValue('yes', 'Boolean')).toBe('yes');
    });

    it('should keep a number that is not written in decimal', () => {
      expect(convertValue('0x10', 'Integer')).toBe('0x10');
      expect(convertValue('0x10', 'Double')).toBe('0x10');
      expect(convertValue('0b11', 'Long')).toBe('0b11');
      expect(convertValue('0o7', 'Float')).toBe('0o7');
      expect(convertValue('1e3', 'Integer')).toBe('1e3');
      expect(convertValue('12.0', 'Integer')).toBe('12.0');
    });

    it('should keep an integer that JavaScript cannot represent exactly', () => {
      expect(convertValue('9007199254740991', 'Long')).toBe(9007199254740991);
      expect(convertValue('-9007199254740991', 'Long')).toBe(-9007199254740991);
      expect(convertValue('9007199254740993', 'Long')).toBe('9007199254740993');
      expect(convertValue('9007199254740992', 'Integer')).toBe(
        '9007199254740992'
      );
    });

    it('should round a Double that JavaScript cannot represent exactly', () => {
      expect(convertValue('9007199254740993', 'Double')).toBe(9007199254740992);
    });

    it('should keep the value for a String, unknown or missing type', () => {
      expect(convertValue('01000', 'String')).toBe('01000');
      expect(convertValue('', 'String')).toBe('');
      expect(convertValue('12', 'Array')).toBe('12');
      expect(convertValue('12', undefined)).toBe('12');
    });

    it('should keep a value that is not a string', () => {
      expect(convertValue(12, 'Integer')).toBe(12);
      expect(convertValue(null, 'Integer')).toBeNull();
      expect(convertValue(['1'], 'Integer')).toEqual(['1']);
    });
  });

  describe('Test function: getFieldTypes', () => {
    it('should map the name of each field to its type', () => {
      expect(
        getFieldTypes([
          { name: 'parentId', type: 'Long' },
          { name: 'label', type: 'String' },
          { name: 'address.zip', type: 'Integer' },
        ])
      ).toEqual({
        parentId: 'Long',
        label: 'String',
        'address.zip': 'Integer',
      });
    });

    it('should key the types under the given prefix', () => {
      expect(
        getFieldTypes(
          [
            { name: 'parentId', type: 'Long' },
            { name: 'address.zip', type: 'Integer' },
          ],
          'entity'
        )
      ).toEqual({
        'entity.parentId': 'Long',
        'entity.address.zip': 'Integer',
      });
    });

    it('should leave out the fields without a type', () => {
      expect(
        getFieldTypes([
          { name: 'a' },
          { name: 'b', type: '' },
          { name: 'c', type: 'Boolean' },
        ])
      ).toEqual({ c: 'Boolean' });
    });

    it('should return no type without fields', () => {
      expect(getFieldTypes(undefined)).toEqual({});
      expect(getFieldTypes([], 'entity')).toEqual({});
    });
  });
});
