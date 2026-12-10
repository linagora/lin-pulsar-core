import { shallowMount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import LinPulsarZoneRenderer from 'src/components/LinPulsarZoneRenderer.vue';
import { registerAclFunctions } from 'src/services/aclService';
import * as federationService from 'src/services/federationService';
import * as localComponentService from 'src/services/localComponentService';
import * as piniaStoreService from 'src/services/piniaStoreService.ts';
import { useLinPulsarZoneStore } from 'src/stores/linPulsarZoneStore';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';

vi.mock('src/services/federationService', () => ({
  loadAsyncComponent: vi.fn(),
}));

vi.mock('src/services/piniaStoreService', () => ({
  getPiniaStore: vi.fn(),
  setPiniaStore: vi.fn(),
}));

vi.mock('src/services/localComponentService', () => ({
  resolveLocalComponent: vi.fn(),
}));

describe('Test component: LinPulsarZoneRenderer', () => {
  let pinia;
  let store;
  let wrapper;

  beforeEach(() => {
    pinia = createPinia();
    setActivePinia(pinia);
    vi.mocked(piniaStoreService.getPiniaStore).mockReturnValue(pinia);
    store = useLinPulsarZoneStore();
    vi.clearAllMocks();
  });

  describe('Test constant: components', () => {
    it('should not call loadAsyncComponent when the zone is not registered in store', async () => {
      wrapper = shallowMount(LinPulsarZoneRenderer, {
        props: { zone: 'unregistered-zone' },
        global: { plugins: [pinia] },
      });

      expect(federationService.loadAsyncComponent).not.toHaveBeenCalled();
      expect(wrapper.vm.components).toEqual([]);
    });

    it('should load components from store when zone is registered and has federated entries', async () => {
      const MockComponentA = {
        name: 'MockComponent',
        template: '<div>Mock</div>',
      };
      const MockComponentB = {
        name: 'MockComponent',
        template: '<div>Mock</div>',
      };
      vi.mocked(federationService.loadAsyncComponent)
        .mockReturnValueOnce(MockComponentA)
        .mockReturnValueOnce(MockComponentB);

      store.registerPlugin('test-zone', 'test-plugin/MockComponentA', {
        title: 'Test',
      });

      store.registerPlugin('test-zone', 'test-plugin/MockComponentB', {});

      wrapper = shallowMount(LinPulsarZoneRenderer, {
        props: { zone: 'test-zone' },
        global: { plugins: [pinia] },
      });

      expect(federationService.loadAsyncComponent).toHaveBeenCalledTimes(2);
      expect(federationService.loadAsyncComponent).toHaveBeenCalledWith(
        'test-plugin/MockComponentA'
      );
      expect(federationService.loadAsyncComponent).toHaveBeenCalledWith(
        'test-plugin/MockComponentB'
      );

      expect(wrapper.vm.components).toHaveLength(2);

      expect(wrapper.vm.components[0].props).toEqual({ title: 'Test' });
      expect(JSON.stringify(wrapper.vm.components[0].component)).toEqual(
        JSON.stringify(MockComponentA)
      );

      expect(wrapper.vm.components[1].props).toEqual({});
      expect(JSON.stringify(wrapper.vm.components[1].component)).toEqual(
        JSON.stringify(MockComponentB)
      );
    });

    it('should resolve a component entry by name without calling loadAsyncComponent', async () => {
      const DirectComponent = {
        name: 'DirectComponent',
        template: '<div>Direct</div>',
      };
      vi.mocked(localComponentService.resolveLocalComponent).mockReturnValue(
        DirectComponent
      );

      store.registerComponent('test-zone', 'DirectComponent', {
        title: 'Direct',
      });

      wrapper = shallowMount(LinPulsarZoneRenderer, {
        props: { zone: 'test-zone' },
        global: { plugins: [pinia] },
      });

      expect(federationService.loadAsyncComponent).not.toHaveBeenCalled();
      expect(localComponentService.resolveLocalComponent).toHaveBeenCalledWith(
        'DirectComponent'
      );

      expect(wrapper.vm.components).toHaveLength(1);
      expect(wrapper.vm.components[0].props).toEqual({ title: 'Direct' });
      expect(wrapper.vm.components[0].component).toBe(DirectComponent);
      expect(wrapper.findComponent(DirectComponent).exists()).toBe(true);
    });

    it('should keep the name as component when it is not registered', async () => {
      vi.mocked(localComponentService.resolveLocalComponent).mockReturnValue(
        'UnknownComponent'
      );

      store.registerComponent('test-zone', 'UnknownComponent');

      wrapper = shallowMount(LinPulsarZoneRenderer, {
        props: { zone: 'test-zone' },
        global: { plugins: [pinia] },
      });

      expect(wrapper.vm.components).toHaveLength(1);
      expect(wrapper.vm.components[0].component).toBe('UnknownComponent');
    });

    it('should render federated and component entries together', async () => {
      const MockPluginComponent = {
        name: 'MockPluginComponent',
        template: '<div>Plugin</div>',
      };
      const DirectComponent = {
        name: 'DirectComponent',
        template: '<div>Direct</div>',
      };
      vi.mocked(federationService.loadAsyncComponent).mockReturnValueOnce(
        MockPluginComponent
      );
      vi.mocked(localComponentService.resolveLocalComponent).mockReturnValue(
        DirectComponent
      );

      store.registerPlugin('test-zone', 'test-plugin/MockPluginComponent');
      store.registerComponent('test-zone', 'DirectComponent');

      wrapper = shallowMount(LinPulsarZoneRenderer, {
        props: { zone: 'test-zone' },
        global: { plugins: [pinia] },
      });

      expect(federationService.loadAsyncComponent).toHaveBeenCalledTimes(1);
      expect(federationService.loadAsyncComponent).toHaveBeenCalledWith(
        'test-plugin/MockPluginComponent'
      );

      expect(wrapper.vm.components).toHaveLength(2);
      expect(wrapper.vm.components[1].component).toBe(DirectComponent);
      expect(wrapper.findComponent(DirectComponent).exists()).toBe(true);
    });
  });

  describe('Test constant: components - reactivity', () => {
    const LabelComponent = {
      name: 'LabelComponent',
      props: { label: { type: String, default: '' } },
      template: '<div>{{ label }}</div>',
    };

    beforeEach(() => {
      vi.mocked(federationService.loadAsyncComponent).mockReturnValue(
        LabelComponent
      );
    });

    it('should update a rendered component when the props of its entry change, without loading it again', async () => {
      store.registerPlugin('test-zone', 'test-plugin/A', { label: 'first' });

      wrapper = shallowMount(LinPulsarZoneRenderer, {
        props: { zone: 'test-zone' },
        global: { plugins: [pinia] },
      });
      expect(wrapper.findComponent(LabelComponent).props('label')).toBe(
        'first'
      );

      store.zones['test-zone'][0].props.label = 'second';
      await nextTick();
      expect(wrapper.findComponent(LabelComponent).props('label')).toBe(
        'second'
      );

      store.zones['test-zone'][0].props = { label: 'third' };
      await nextTick();
      expect(wrapper.findComponent(LabelComponent).props('label')).toBe(
        'third'
      );
      expect(federationService.loadAsyncComponent).toHaveBeenCalledTimes(1);
    });

    it('should render an entry registered after mounting', async () => {
      wrapper = shallowMount(LinPulsarZoneRenderer, {
        props: { zone: 'test-zone' },
        global: { plugins: [pinia] },
      });
      expect(wrapper.vm.components).toHaveLength(0);

      store.registerPlugin('test-zone', 'test-plugin/A', { label: 'late' });
      await nextTick();

      expect(wrapper.findComponent(LabelComponent).props('label')).toBe('late');
    });
  });

  describe('Test constant: components - ACL', () => {
    const MockComponent = {
      name: 'MockComponent',
      props: { entity: { type: Object, default: undefined } },
      template: '<div>Mock</div>',
    };

    beforeEach(() => {
      vi.mocked(federationService.loadAsyncComponent).mockReturnValue(
        MockComponent
      );
      // Each test registers its functions again, which logs an override warning.
      vi.spyOn(globalThis.console, 'warn').mockImplementation(() => {});
      registerAclFunctions({
        allow: () => true,
        deny: () => false,
        isLoaded: ({ entity }) => entity.id !== undefined,
      });
    });

    afterEach(() => {
      vi.restoreAllMocks();
    });

    it('should render only the entries allowed by their ACL rule, keyed by their position in the zone', () => {
      store.registerPlugin('test-zone', 'test-plugin/A');
      store.registerPlugin('test-zone', 'test-plugin/B', {}, ['deny']);
      store.registerPlugin('test-zone', 'test-plugin/C', {}, ['allow']);

      wrapper = shallowMount(LinPulsarZoneRenderer, {
        props: { zone: 'test-zone' },
        global: { plugins: [pinia] },
      });

      expect(wrapper.vm.components.map((entry) => entry.key)).toEqual([0, 2]);
    });

    it('should update the rendered entries when the entity changes, without loading their components again', async () => {
      store.registerPlugin('test-zone', 'test-plugin/A', {}, ['isLoaded']);

      wrapper = shallowMount(LinPulsarZoneRenderer, {
        props: { zone: 'test-zone', entity: {} },
        global: { plugins: [pinia] },
      });
      expect(wrapper.vm.components).toHaveLength(0);

      await wrapper.setProps({ entity: { id: '1' } });
      expect(wrapper.vm.components).toHaveLength(1);

      await wrapper.setProps({ entity: { id: '2' } });
      expect(wrapper.vm.components).toHaveLength(1);
      expect(federationService.loadAsyncComponent).toHaveBeenCalledTimes(1);
    });

    it('should render the default slot when every entry is refused', () => {
      store.registerPlugin('test-zone', 'test-plugin/A', {}, ['deny']);

      wrapper = shallowMount(LinPulsarZoneRenderer, {
        props: { zone: 'test-zone' },
        slots: { default: '<span class="fallback">Fallback</span>' },
        global: { plugins: [pinia] },
      });

      expect(wrapper.find('.fallback').exists()).toBe(true);
    });

    it('should give the entity to the rendered components only when the zone receives one', async () => {
      store.registerPlugin('test-zone', 'test-plugin/A');

      wrapper = shallowMount(LinPulsarZoneRenderer, {
        props: { zone: 'test-zone' },
        global: { plugins: [pinia] },
      });
      expect(wrapper.vm.entityAttrs).toEqual({});

      await wrapper.setProps({ entity: { id: '1' } });
      expect(wrapper.vm.entityAttrs).toEqual({ entity: { id: '1' } });
      expect(wrapper.findComponent(MockComponent).props('entity')).toEqual({
        id: '1',
      });
    });

    it.each([
      ['a string', 'tag'],
      ['null', null],
      ['an array', [{ id: '1' }]],
    ])(
      'should evaluate the rules without entity when the entity is %s, and still give it to the components',
      async (_, entity) => {
        registerAclFunctions({
          hasEmptyEntity: (context) => Object.keys(context.entity).length === 0,
        });
        store.registerPlugin('test-zone', 'test-plugin/A', {}, ['isLoaded']);
        store.registerPlugin('test-zone', 'test-plugin/B', {}, [
          'hasEmptyEntity',
        ]);

        wrapper = shallowMount(LinPulsarZoneRenderer, {
          props: { zone: 'test-zone', entity },
          global: { plugins: [pinia] },
        });

        expect(wrapper.vm.aclEntity).toBeUndefined();
        expect(wrapper.vm.components.map((entry) => entry.key)).toEqual([1]);
        expect(wrapper.vm.entityAttrs).toEqual({ entity });
      }
    );
  });
});
