import nunjucks from 'nunjucks';
import { useNunjucks } from 'src/composables/useNunjucks';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { computed, reactive, ref } from 'vue';

const mockRenderString = vi.hoisted(() => vi.fn((str) => `rendered:${str}`));
const mockEnv = vi.hoisted(() => ({ current: null }));

vi.mock('src/services/nunjucksService', () => ({
  getNunjucksEnv: () => mockEnv.current ?? { renderString: mockRenderString },
}));

describe('Test composable: useNunjucks', () => {
  describe('Test function: render', () => {
    let render;

    beforeEach(() => {
      mockRenderString.mockClear();
      render = useNunjucks().render;
    });

    it('should render a string value as a Nunjucks template', () => {
      expect(render('hello', {})).toBe('rendered:hello');
    });

    it('should pass the context to the Nunjucks environment', () => {
      const context = { name: 'Alice' };
      mockRenderString.mockImplementationOnce(
        (str, ctx) => `${str}:${ctx.name}`
      );

      expect(render('hello', context)).toBe('hello:Alice');
    });

    it('should recursively render string items in an array', () => {
      expect(render(['a', 'b'], {})).toEqual(['rendered:a', 'rendered:b']);
    });

    it('should recursively render string properties of an object', () => {
      expect(render({ foo: 'bar', baz: 'qux' }, {})).toEqual({
        foo: 'rendered:bar',
        baz: 'rendered:qux',
      });
    });

    it('should recursively render strings in nested objects and arrays', () => {
      expect(render({ a: { b: ['x', 'y'] } }, {})).toEqual({
        a: { b: ['rendered:x', 'rendered:y'] },
      });
    });

    it('should return non-string primitive values as-is', () => {
      expect(render(42, {})).toBe(42);
      expect(render(true, {})).toBe(true);
    });

    it('should return null as-is', () => {
      expect(render(null, {})).toBeNull();
    });

    it('should return non-plain objects as-is', () => {
      const date = new Date('2026-06-15T00:00:00.000Z');

      expect(render(date, {})).toBe(date);
      expect(mockRenderString).not.toHaveBeenCalled();
    });

    const details = { a: 1, nested: { b: 2 } };
    const context = { entity: { details }, list: [details], name: 'Alice' };

    it('should return entity.details without rendering it', () => {
      expect(render('{{ entity.details }}', context)).toEqual(details);
      expect(mockRenderString).not.toHaveBeenCalled();
    });

    it('should resolve a single-segment lookup (no dot)', () => {
      expect(render('{{ entity }}', context)).toEqual(context.entity);
      expect(mockRenderString).not.toHaveBeenCalled();
    });

    it('should resolve a deeply nested lookup', () => {
      expect(render('{{ entity.details.nested }}', context)).toEqual(
        details.nested
      );
    });

    it('should resolve lookups nested in objects and arrays', () => {
      expect(
        render({ cfg: '{{ entity.details }}', label: 'hi' }, context)
      ).toEqual({ cfg: details, label: 'rendered:hi' });
      expect(render(['{{ entity.details }}'], context)).toEqual([details]);
    });

    it('should tolerate any spacing around the {{ }} delimiters and the expression', () => {
      expect(render('{{entity.details}}', context)).toEqual(details);
      expect(render('  {{  entity.details  }}  ', context)).toEqual(details);
    });

    it('should return a deep clone that does not share references with the context', () => {
      const ctx = { entity: { details: { nested: { x: 1 } } } };
      const result = render('{{ entity.details }}', ctx);
      result.nested.x = 99;
      expect(ctx.entity.details.nested.x).toBe(1);
    });

    it('should resolve through a Vue reactive context', () => {
      const ctx = reactive({ entity: { details: { id: 1 } } });
      expect(render('{{ entity.details }}', ctx)).toEqual({ id: 1 });
      expect(mockRenderString).not.toHaveBeenCalled();
    });

    it('should resolve through a Vue reactive nested value', () => {
      const details2 = reactive({ id: 1 });
      expect(
        render('{{ entity.details }}', { entity: { details: details2 } })
      ).toEqual({ id: 1 });
      expect(mockRenderString).not.toHaveBeenCalled();
    });

    it('should render normally when the lookup uses bracket notation', () => {
      for (const tpl of [
        "{{ entity['details'] }}",
        '{{ entity["details"] }}',
        '{{ list[0] }}',
      ]) {
        expect(render(tpl, context)).toBe(`rendered:${tpl}`);
      }
    });

    it('should render normally when the context is not a plain object', () => {
      const nullProtoCtx = Object.assign(Object.create(null), {
        entity: { details },
      });
      expect(render('{{ entity.details }}', nullProtoCtx)).toBe(
        'rendered:{{ entity.details }}'
      );
    });

    it('should return an array resolved by a single lookup without rendering it', () => {
      expect(render('{{ list }}', context)).toEqual([details]);
      expect(
        render({ items: '{{ entity.tags }}' }, { entity: { tags: ['a', 'b'] } })
      ).toEqual({
        items: ['a', 'b'],
      });
      expect(mockRenderString).not.toHaveBeenCalled();
    });

    it('should return an empty array resolved by a single lookup', () => {
      expect(render('{{ entity.rows }}', { entity: { rows: [] } })).toEqual([]);
    });

    it('should return a deep clone of a resolved array', () => {
      const ctx = { entity: { rows: [{ id: 1 }] } };
      const result = render('{{ entity.rows }}', ctx);
      result[0].id = 99;
      result.push({ id: 2 });
      expect(ctx.entity.rows).toEqual([{ id: 1 }]);
    });

    it('should resolve an array through a Vue reactive context', () => {
      const ctx = reactive({ entity: { rows: [{ id: 1, values: ['a'] }] } });
      expect(render('{{ entity.rows }}', ctx)).toEqual([
        { id: 1, values: ['a'] },
      ]);
      expect(mockRenderString).not.toHaveBeenCalled();
    });

    it('should resolve an array whose entries hold Vue proxies', () => {
      const form = ref({ rows: [{ id: 'R1', values: ['P1'] }] });
      form.value.rows = form.value.rows.map(({ id, values }) => ({
        id,
        values,
      }));

      expect(
        render('{{ entity.rows }}', { entity: { ...form.value } })
      ).toEqual([{ id: 'R1', values: ['P1'] }]);
    });

    it('should resolve an object whose properties hold Vue proxies', () => {
      const form = ref({ details: { nested: { id: 1 } } });
      form.value.details = { nested: form.value.details.nested };

      expect(
        render('{{ entity.details }}', { entity: { ...form.value } })
      ).toEqual({ nested: { id: 1 } });
    });

    it('should resolve a cyclic value, keeping its cycle', () => {
      const node = { id: 1, children: [] };
      node.children.push(node);

      const result = render('{{ entity.node }}', { entity: { node } });

      expect(result.children[0]).toBe(result);
      expect(result).not.toBe(node);
    });

    it('should resolve a value shared twice as one copy', () => {
      const shared = reactive({ id: 'R1' });
      const ctx = { entity: { rows: [shared, shared] } };

      const result = render('{{ entity.rows }}', ctx);

      expect(result[0]).toBe(result[1]);
      expect(result[0]).toEqual({ id: 'R1' });
    });

    it('should resolve a Vue ref nested in the value as its value', () => {
      const ctx = {
        entity: { rows: [{ id: ref('R1'), values: ref(['P1']) }] },
      };

      expect(render('{{ entity.rows }}', ctx)).toEqual([
        { id: 'R1', values: ['P1'] },
      ]);
    });

    it('should keep a `__proto__` key as an own property', () => {
      const rows = JSON.parse('[{"__proto__": {"polluted": true}}]');

      const result = render('{{ entity.rows }}', { entity: { rows } });

      expect(Object.hasOwn(result[0], '__proto__')).toBe(true);
      expect(result[0].polluted).toBeUndefined();
      expect({}.polluted).toBeUndefined();
    });

    it('should render normally when the resolved value cannot be cloned', () => {
      const ctx = { entity: { rows: [{ onClick: () => {} }] } };

      expect(render('{{ entity.rows }}', ctx)).toBe(
        'rendered:{{ entity.rows }}'
      );
    });

    it('should keep a computed over a resolved array reactive to its items', () => {
      const entity = reactive({ rows: [{ id: 1 }] });
      const rows = computed(() => render('{{ entity.rows }}', { entity }));

      expect(rows.value).toEqual([{ id: 1 }]);
      entity.rows.push({ id: 2 });
      expect(rows.value).toEqual([{ id: 1 }, { id: 2 }]);
      entity.rows[0].id = 3;
      expect(rows.value).toEqual([{ id: 3 }, { id: 2 }]);
    });

    it('should keep a computed over a resolved object reactive to its nested properties', () => {
      const entity = reactive({ details: { nested: { id: 1 } } });
      const details = computed(() =>
        render('{{ entity.details }}', { entity })
      );

      expect(details.value).toEqual({ nested: { id: 1 } });
      entity.details.nested.id = 2;
      expect(details.value).toEqual({ nested: { id: 2 } });
    });

    it('should render normally when the lookup walks through an array', () => {
      expect(render('{{ list.length }}', context)).toBe(
        'rendered:{{ list.length }}'
      );
    });

    it('should render normally when the lookup does not resolve to a plain object', () => {
      expect(render('{{ entity.missing }}', context)).toBe(
        'rendered:{{ entity.missing }}'
      );
      expect(render('{{ name.length }}', context)).toBe(
        'rendered:{{ name.length }}'
      );
    });

    it('should render normally when the template uses Nunjucks whitespace control syntax', () => {
      for (const tpl of [
        '{{- entity.details -}}',
        '{{- entity.details }}',
        '{{ entity.details -}}',
      ]) {
        expect(render(tpl, context)).toBe(`rendered:${tpl}`);
      }
    });

    it('should render normally when the template is not a single expression', () => {
      for (const tpl of [
        'x{{ entity.details }}',
        '{{ entity.details }}{{ name }}',
        '{{ entity.details }} suffix',
      ]) {
        expect(render(tpl, context)).toBe(`rendered:${tpl}`);
      }
    });

    it('should render normally when the expression is not a plain lookup', () => {
      for (const tpl of [
        '{{ entity.details | dump }}',
        '{{ getDetails() }}',
        '{{ 1 + 2 }}',
      ]) {
        expect(render(tpl, context)).toBe(`rendered:${tpl}`);
      }
    });

    it('should render normally when the lookup resolves to a prototype-polluted property', () => {
      Object.prototype.polluted = { x: 1 };
      try {
        expect(render('{{ entity.polluted }}', context)).toBe(
          'rendered:{{ entity.polluted }}'
        );
      } finally {
        delete Object.prototype.polluted;
      }
    });

    it('should render normally when the lookup resolves to an inherited Object.prototype property', () => {
      expect(render('{{ entity.toString }}', context)).toBe(
        'rendered:{{ entity.toString }}'
      );
      expect(mockRenderString).toHaveBeenCalledOnce();
      mockRenderString.mockClear();
      expect(render('{{ entity.hasOwnProperty }}', context)).toBe(
        'rendered:{{ entity.hasOwnProperty }}'
      );
      expect(mockRenderString).toHaveBeenCalledOnce();
    });

    it('should refuse to walk the prototype chain', () => {
      for (const tpl of [
        '{{ __proto__ }}',
        '{{ entity.constructor }}',
        '{{ entity.constructor.prototype }}',
      ]) {
        expect(render(tpl, context)).toBe(`rendered:${tpl}`);
      }
    });
  });

  describe('Test function: render, with value types', () => {
    const context = {
      entity: {
        libelle: 'Siège',
        codePostal: '01000',
        parentHierarchieId: 12,
        disabled: false,
        tags: ['a'],
        address: { zip: 75001 },
      },
    };

    /**
     * Renders a value with `render` and value types over a real Nunjucks environment.
     * @param value - The value to render.
     * @param types - The value types.
     * @returns The rendered value.
     */
    function render(value, types) {
      mockEnv.current = new nunjucks.Environment();
      return useNunjucks().render(value, context, types);
    }

    afterEach(() => {
      mockEnv.current = null;
    });

    it('should convert the output of the templates reading a typed path', () => {
      expect(
        render(
          {
            libelle: '{{ entity.libelle }}',
            codePostal: '{{ entity.codePostal }}',
            parentHierarchieId: '{{ entity.parentHierarchieId }}',
            disabled: '{{ entity.disabled }}',
          },
          {
            'entity.parentHierarchieId': 'Long',
            'entity.disabled': 'Boolean',
            'entity.codePostal': 'String',
          }
        )
      ).toEqual({
        libelle: 'Siège',
        codePostal: '01000',
        parentHierarchieId: 12,
        disabled: false,
      });
    });

    it('should convert a typed lookup wherever it is in the value', () => {
      expect(
        render(
          {
            servicesFonctions: [
              { anahServiceId: '{{ entity.parentHierarchieId }}' },
            ],
            nested: { zip: '{{ entity.address.zip }}' },
          },
          {
            'entity.parentHierarchieId': 'Integer',
            'entity.address.zip': 'Integer',
          }
        )
      ).toEqual({
        servicesFonctions: [{ anahServiceId: 12 }],
        nested: { zip: 75001 },
      });
      expect(
        render('{{ entity.parentHierarchieId }}', {
          'entity.parentHierarchieId': 'Integer',
        })
      ).toBe(12);
    });

    it('should not convert by the key of the value', () => {
      expect(
        render(
          { parentHierarchieId: '{{ entity.parentHierarchieId }}' },
          { parentHierarchieId: 'Integer' }
        )
      ).toEqual({ parentHierarchieId: '12' });
    });

    it('should keep every value as a string without types', () => {
      expect(
        render({ parentHierarchieId: '{{ entity.parentHierarchieId }}' })
      ).toEqual({ parentHierarchieId: '12' });
    });

    it('should convert an empty output of a typed lookup to null', () => {
      expect(
        render(
          {
            parentHierarchieId: '{{ entity.missing }}',
            name: '{{ entity.libelle }}{{ entity.missing }}',
          },
          { 'entity.missing': 'Double' }
        )
      ).toEqual({ parentHierarchieId: null, name: 'Siège' });
    });

    it('should keep the templates that are not a single lookup as strings', () => {
      expect(
        render(
          {
            sum: '{{ entity.parentHierarchieId + 1 }}',
            text: 'id {{ entity.parentHierarchieId }}',
          },
          { 'entity.parentHierarchieId': 'Integer' }
        )
      ).toEqual({ sum: '13', text: 'id 12' });
    });

    it('should keep a lookup resolved to an array or an object as-is', () => {
      expect(
        render(
          { tags: '{{ entity.tags }}', address: '{{ entity.address }}' },
          {
            'entity.tags': 'Integer',
            'entity.address': 'Integer',
            'entity.address.zip': 'String',
          }
        )
      ).toEqual({ tags: ['a'], address: { zip: 75001 } });
    });

    it('should return a value that is not a string, an array or a plain object as-is', () => {
      class Payload {
        constructor() {
          this.id = '12';
        }
      }
      const payload = new Payload();

      expect(render(payload, { 'entity.parentHierarchieId': 'Integer' })).toBe(
        payload
      );
    });
  });

  describe('Test function: renderJson', () => {
    const context = {
      form: {
        name: 'A&B <"C">',
        comment: '',
        count: 3,
        enabled: false,
        period: { start: '2026-12-01T00:00:00+01:00', end: null },
        tags: ['a', 'b'],
        rows: [],
      },
    };

    /**
     * Renders a value with `renderJson` over a real Nunjucks environment.
     * @param value - The JSON value to render.
     * @param autoescape - Whether the environment escapes its output.
     * @returns The rendered value.
     */
    function renderJson(value, autoescape = false) {
      mockEnv.current = new nunjucks.Environment(null, { autoescape });
      return useNunjucks().renderJson(value, context);
    }

    afterEach(() => {
      mockEnv.current = null;
    });

    it('should parse the outputs that are valid JSON', () => {
      expect(
        renderJson({
          count: '{{- form.count -}}',
          enabled: '{{form.enabled}}',
          period: '{{ form.period }}',
          tags: '{{ form.tags | dump }}',
          quoted: '{{ form.name | dump }}',
          none: '{{ none | dump }}',
        })
      ).toEqual({
        count: 3,
        enabled: false,
        period: context.form.period,
        tags: ['a', 'b'],
        quoted: 'A&B <"C">',
        none: null,
      });
    });

    it('should keep an array resolved by a single lookup, without dump', () => {
      expect(renderJson({ tags: '{{ form.tags }}' })).toEqual({
        tags: ['a', 'b'],
      });
    });

    it('should keep an empty array resolved by a single lookup, not null', () => {
      expect(renderJson({ rows: '{{ form.rows }}' })).toEqual({ rows: [] });
    });

    it('should render the empty outputs as null', () => {
      expect(
        renderJson({
          comment: '{{ form.comment }}',
          end: '{{ form.period.end }}',
          unknown: '{{ form.unknown }}',
          block: '{% if false %}x{% endif %}',
        })
      ).toEqual({ comment: null, end: null, unknown: null, block: null });
    });

    it('should not escape the values, even with autoescape', () => {
      const env = new nunjucks.Environment(null, { autoescape: true });
      mockEnv.current = env;

      expect(
        useNunjucks().renderJson(
          {
            name: '{{ form.name }}',
            label: "{{ 'many' if form.count > 2 else 'few' }}",
            escaped: '{{ form.name | escape }}',
          },
          context
        )
      ).toEqual({
        name: 'A&B <"C">',
        label: 'many',
        escaped: 'A&amp;B &lt;&quot;C&quot;&gt;',
      });
      expect(env.opts.autoescape).toBe(true);
    });

    it('should name the copyable values when a single lookup resolves to one it cannot copy', () => {
      mockEnv.current = new nunjucks.Environment(null, {});

      expect(() =>
        useNunjucks().renderJson(
          { rows: '{{ form.rows }}' },
          { form: { rows: [{ onClick: () => {} }] } }
        )
      ).toThrow('on a value structuredClone can copy (no function)');
    });

    it('should throw on an object rendered without dump', () => {
      expect(() => renderJson({ item: '{{ form.period or none }}' })).toThrow(
        'Use a single lookup (`{{ form.tags }}`) on a value structuredClone can copy (no function), or the `dump` filter'
      );
      expect(() => renderJson(['[{{ [form.period] }}]'])).toThrow(
        'Cannot render an object as JSON'
      );
    });

    it('should restore autoescape when the render throws', () => {
      const env = new nunjucks.Environment(null, {
        autoescape: true,
        throwOnUndefined: true,
      });
      mockEnv.current = env;

      expect(() =>
        useNunjucks().renderJson({ unknown: '{{ form.unknown }}' }, context)
      ).toThrow();
      expect(env.opts.autoescape).toBe(true);
    });

    it('should keep the other outputs as strings, recursively', () => {
      const date = new Date('2026-06-15T00:00:00.000Z');

      expect(
        renderJson({
          text: 'Count: {{ form.count }}',
          tags: ['#{{ form.count }}', '{% if form.count %}yes{% endif %}'],
          date,
          number: 2,
        })
      ).toEqual({ text: 'Count: 3', tags: ['#3', 'yes'], date, number: 2 });
    });
  });

  describe('Test function: renderString', () => {
    let renderString;

    beforeEach(() => {
      mockRenderString.mockClear();
      renderString = useNunjucks().renderString;
    });

    const details = { a: 1, nested: { b: 2 } };
    const context = { entity: { id: 7, details }, list: [1, 2], name: 'Alice' };

    it('should render a string value as a Nunjucks template', () => {
      expect(renderString('/users/{{ entity.id }}', context)).toBe(
        'rendered:/users/{{ entity.id }}'
      );
    });

    it('should pass the context to the Nunjucks environment', () => {
      mockRenderString.mockImplementationOnce(
        (str, ctx) => `${str}:${ctx.name}`
      );

      expect(renderString('hello', context)).toBe('hello:Alice');
    });

    it('should never short-circuit a shape that render resolves to an object or an array', () => {
      const { render } = useNunjucks();

      for (const tpl of [
        '{{ entity }}',
        '{{ entity.details }}',
        '{{ entity.details.nested }}',
        '{{ list }}',
      ]) {
        expect(render(tpl, context)).toBeTypeOf('object');
        expect(renderString(tpl, context)).toBe(`rendered:${tpl}`);
      }
    });

    it('should behave like render for any template that is not a bare lookup', () => {
      const { render } = useNunjucks();

      for (const tpl of [
        '/users/{{ entity.id }}',
        '/users',
        '{{ entity.id }}',
        '{{ 1 + 2 }}',
        '{{ entity.missing }}',
      ]) {
        expect(renderString(tpl, context)).toBe(render(tpl, context));
      }
    });
  });
});
