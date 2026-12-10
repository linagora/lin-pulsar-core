import { pathToFileURL } from 'node:url';
import {
  getInstance,
  registerRemotes,
} from '@module-federation/enhanced/runtime';
import { createPinia, setActivePinia } from 'pinia';
import { useLinPulsarAcl } from 'src/composables/useLinPulsarAcl';
import { linPulsarModuleFederation } from 'src/lifecycle/linPulsarModuleFederation';
import { registerAclFunctions } from 'src/services/aclService';
import * as federationService from 'src/services/federationService';
import { getHttpClient } from 'src/services/httpClientService';
import * as i18nService from 'src/services/i18nService';
import * as linPulsarModuleConfigurationService from 'src/services/linPulsarModuleConfigurationService';
import * as localComponentService from 'src/services/localComponentService';
import * as nunjucksService from 'src/services/nunjucksService';
import * as piniaStoreService from 'src/services/piniaStoreService';
import { useLinPulsarUserStore } from 'src/stores/linPulsarUserStore';
import { useLinPulsarZoneStore } from 'src/stores/linPulsarZoneStore';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@module-federation/enhanced/runtime', () => ({
  getInstance: vi.fn(),
  registerRemotes: vi.fn(),
}));

vi.mock('src/composables/useLinPulsarAcl', () => ({
  useLinPulsarAcl: vi.fn(),
}));

vi.mock('src/services/aclService', () => ({
  registerAclFunctions: vi.fn(),
}));

vi.mock('src/services/federationService', () => ({
  getModuleFederation: vi.fn(),
  setModuleFederation: vi.fn(),
}));

vi.mock('src/services/httpClientService', () => ({
  getHttpClient: vi.fn(),
}));

vi.mock('src/services/i18nService', () => ({
  getI18nInstance: vi.fn(),
}));

vi.mock('src/services/linPulsarModuleConfigurationService', () => ({
  registerModuleHostConfiguration: vi.fn(),
}));

vi.mock('src/services/localComponentService', () => ({
  getLocalComponent: vi.fn(),
  registerLocalComponents: vi.fn(),
}));

vi.mock('src/services/nunjucksService', () => ({
  getNunjucksEnv: vi.fn(),
}));

vi.mock('src/services/piniaStoreService', () => ({
  getPiniaStore: vi.fn(),
  setPiniaStore: vi.fn(),
}));

describe('Test object: linPulsarModuleFederation', () => {
  const config = {
    instanceId: 'test-module',
    remoteName: 'testModule',
    lifecycleRemote: 'testModule/lifecycle',
    routesRemote: 'testModule/routes',
    i18nRemote: 'testModule/i18n',
    basePath: '/test-module',
    zones: [],
  };
  const remotes = [{ name: 'testModule', entry: '/testModule/manifest.json' }];
  const modules = ['/modules/test.json'];

  let pinia;
  let loadRemote;
  let setLocaleMessage;
  let router;
  let remoteModule;
  let federationInstance;

  /**
   * Mocks a fetch implementation serving one module configuration file.
   * @param moduleConfig - The module configuration returned for /modules/test.json.
   */
  function stubFetch(moduleConfig) {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url) => ({ ok: true, url, json: async () => moduleConfig }))
    );
  }

  afterEach(() => {
    vi.restoreAllMocks();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    // Every loaded file is logged with console.debug: silenced to keep the test output readable.
    vi.spyOn(globalThis.console, 'debug').mockImplementation(() => {});
    pinia = createPinia();
    setActivePinia(pinia);
    vi.mocked(piniaStoreService.getPiniaStore).mockReturnValue(pinia);

    remoteModule = {
      setup: vi.fn(async () => ({ success: true })),
      configure: vi.fn(async () => ({ success: true })),
      initialize: vi.fn(async () => ({ success: true })),
      ready: vi.fn(async () => ({ success: true })),
      postInit: vi.fn(async () => ({ success: true })),
    };

    loadRemote = vi.fn(async (remote) => {
      if (remote === 'testModule/lifecycle') {
        return { default: remoteModule };
      }
      if (remote === 'testModule/routes') {
        return { default: [] };
      }
      return { default: {} };
    });
    federationInstance = { loadRemote };
    vi.mocked(getInstance).mockReturnValue(federationInstance);
    vi.mocked(federationService.getModuleFederation).mockReturnValue(
      federationInstance
    );

    setLocaleMessage = vi.fn();
    vi.mocked(i18nService.getI18nInstance).mockReturnValue({
      global: {
        messages: { value: { 'en-US': { existing: 'kept' } } },
        setLocaleMessage,
      },
    });

    vi.mocked(nunjucksService.getNunjucksEnv).mockReturnValue({
      renderString: vi.fn((template) => template),
    });

    router = {
      hasRoute: vi.fn(() => false),
      removeRoute: vi.fn(),
      addRoute: vi.fn(),
      beforeEach: vi.fn(),
      resolve: vi.fn(),
    };
    vi.mocked(useLinPulsarAcl).mockReturnValue({
      isAllowed: vi.fn((acl) => !acl?.includes('refused')),
      resolveRedirect: vi.fn(() => '/landing'),
    });
  });

  describe('Test function: init', () => {
    it('should register remotes and share the federation instance with the lin-pulsar-core', async () => {
      stubFetch(config);

      await linPulsarModuleFederation.init({ router, remotes, modules });

      expect(registerRemotes).toHaveBeenCalledWith(remotes);
      expect(federationService.setModuleFederation).toHaveBeenCalledWith(
        federationInstance
      );
    });

    it('should register the provided host-local components', async () => {
      stubFetch(config);
      const localComponents = {
        MyLocalComponent: { name: 'MyLocalComponent' },
      };

      await linPulsarModuleFederation.init({
        router,
        remotes,
        modules,
        localComponents,
      });

      expect(
        localComponentService.registerLocalComponents
      ).toHaveBeenCalledWith(localComponents);
    });

    it('should not register local components when none are provided', async () => {
      stubFetch(config);

      await linPulsarModuleFederation.init({ router, remotes, modules });

      expect(
        localComponentService.registerLocalComponents
      ).not.toHaveBeenCalled();
    });

    it('should run all lifecycle phases in order for a loaded module', async () => {
      stubFetch(config);

      await linPulsarModuleFederation.init({ router, remotes, modules });

      expect(loadRemote).toHaveBeenCalledWith('testModule/lifecycle');
      expect(
        linPulsarModuleConfigurationService.registerModuleHostConfiguration
      ).toHaveBeenCalledWith(config);
      expect(remoteModule.setup).toHaveBeenCalledTimes(1);
      expect(remoteModule.configure).toHaveBeenCalledWith(config);
      expect(remoteModule.initialize).toHaveBeenCalledWith(config);
      expect(remoteModule.ready).toHaveBeenCalledWith(config);
      expect(remoteModule.postInit).toHaveBeenCalledWith(config);

      const order = [
        remoteModule.setup,
        remoteModule.configure,
        remoteModule.initialize,
        remoteModule.ready,
        remoteModule.postInit,
      ].map((hook) => hook.mock.invocationCallOrder[0]);
      expect(order).toEqual([...order].sort((a, b) => a - b));
    });

    it('should fetch each provided module configuration file', async () => {
      const errorSpy = vi
        .spyOn(globalThis.console, 'error')
        .mockImplementation(() => {});
      const fetchMock = vi.fn(async () => ({ ok: false }));
      vi.stubGlobal('fetch', fetchMock);

      await linPulsarModuleFederation.init({
        router,
        remotes,
        modules: ['/modules/a.json', '/modules/b.json'],
      });

      expect(fetchMock).toHaveBeenCalledWith('/modules/a.json');
      expect(fetchMock).toHaveBeenCalledWith('/modules/b.json');
      expect(errorSpy).toHaveBeenCalledTimes(2);
    });

    it('should skip and log a module whose configuration file fails to load', async () => {
      const errorSpy = vi
        .spyOn(globalThis.console, 'error')
        .mockImplementation(() => {});
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => ({ ok: false, status: 404 }))
      );

      await linPulsarModuleFederation.init({ router, remotes, modules });

      expect(loadRemote).not.toHaveBeenCalled();
      expect(errorSpy).toHaveBeenCalledWith(
        `[LinPulsar Core] Failed to load file: ${modules[0]} (HTTP 404)`
      );
    });

    it('should skip a module whose configuration file holds an invalid configuration', async () => {
      const errorSpy = vi
        .spyOn(globalThis.console, 'error')
        .mockImplementation(() => {});
      const files = {
        '/modules/no-lifecycle.json': { ...config, lifecycleRemote: undefined },
        '/modules/bad-ref.json': {
          ...config,
          lifecycleRemote: { type: 'component' },
        },
        '/modules/bad-zones.json': { ...config, zones: ['bad'] },
      };
      vi.stubGlobal(
        'fetch',
        vi.fn(async (url) => ({ ok: true, url, json: async () => files[url] }))
      );

      await linPulsarModuleFederation.init({
        router,
        remotes,
        modules: Object.keys(files),
      });

      expect(loadRemote).not.toHaveBeenCalled();
      Object.keys(files).forEach((file) =>
        expect(errorSpy).toHaveBeenCalledWith(
          `[LinPulsar Core] Invalid content in file: ${file}`
        )
      );
    });

    it('should register module routes on the router, replacing existing ones', async () => {
      stubFetch(config);
      loadRemote.mockImplementation(async (remote) => {
        if (remote === 'testModule/lifecycle') {
          return { default: remoteModule };
        }
        if (remote === 'testModule/routes') {
          return {
            default: [
              {
                name: 'test-route',
                path: '/test-module',
                component: 'testModule/Page',
              },
            ],
          };
        }
        return { default: {} };
      });
      router.hasRoute = vi.fn(() => true);

      await linPulsarModuleFederation.init({ router, remotes, modules });

      expect(router.removeRoute).toHaveBeenCalledWith('test-route');
      expect(router.addRoute).toHaveBeenCalledTimes(1);
      expect(router.addRoute.mock.calls[0][0]).toMatchObject({
        name: 'test-route',
        path: '/test-module',
      });
    });

    it('should render the meta and the child routes of a module route with the module configuration', async () => {
      stubFetch(config);
      vi.mocked(nunjucksService.getNunjucksEnv).mockReturnValue({
        renderString: vi.fn((template, context) =>
          template.replace('{{ config.basePath }}', context.config.basePath)
        ),
      });
      loadRemote.mockImplementation(async (remote) => {
        if (remote === 'testModule/lifecycle') {
          return { default: remoteModule };
        }
        if (remote === 'testModule/routes') {
          return {
            default: [
              {
                name: 'parent',
                path: '{{ config.basePath }}',
                component: 'testModule/Page',
                meta: {
                  title: '{{ config.basePath }}',
                  breadcrumbs: ['{{ config.basePath }}', 'static'],
                  nested: { label: '{{ config.basePath }}', order: 2 },
                  visible: true,
                },
                children: [
                  {
                    name: 'child',
                    path: '{{ config.basePath }}/child',
                    component: 'testModule/Child',
                  },
                ],
              },
            ],
          };
        }
        return { default: {} };
      });

      await linPulsarModuleFederation.init({ router, remotes, modules });

      const route = router.addRoute.mock.calls[0][0];

      expect(route.path).toBe('/test-module');
      expect(route.meta).toEqual({
        title: '/test-module',
        breadcrumbs: ['/test-module', 'static'],
        nested: { label: '/test-module', order: 2 },
        visible: true,
      });
      expect(route.children).toHaveLength(1);
      expect(route.children[0]).toMatchObject({
        name: 'child',
        path: '/test-module/child',
        children: [],
        meta: undefined,
      });
    });

    it('should merge module i18n messages into the host i18n instance', async () => {
      stubFetch(config);
      loadRemote.mockImplementation(async (remote) => {
        if (remote === 'testModule/lifecycle') {
          return { default: remoteModule };
        }
        if (remote === 'testModule/i18n') {
          return { default: { 'en-US': { added: 'value' } } };
        }
        return { default: [] };
      });

      await linPulsarModuleFederation.init({ router, remotes, modules });

      expect(setLocaleMessage).toHaveBeenCalledWith('en-US', {
        added: 'value',
        existing: 'kept',
      });
    });

    it('should load elements referenced by federated entries through module federation', async () => {
      stubFetch({
        ...config,
        lifecycleRemote: { type: 'federated', plugin: 'testModule/lifecycle' },
      });

      await linPulsarModuleFederation.init({ router, remotes, modules });

      expect(loadRemote).toHaveBeenCalledWith('testModule/lifecycle');
      expect(remoteModule.setup).toHaveBeenCalledTimes(1);
    });

    it('should resolve elements referenced by component entries against local components', async () => {
      stubFetch({
        ...config,
        lifecycleRemote: { type: 'component', component: 'localLifecycle' },
        routesRemote: { type: 'component', component: 'localRoutes' },
        i18nRemote: { type: 'component', component: 'localI18n' },
      });
      const locals = {
        localLifecycle: remoteModule,
        localRoutes: [
          { name: 'local-route', path: '/local', component: 'localPage' },
        ],
        localI18n: { 'en-US': { added: 'value' } },
      };
      vi.mocked(localComponentService.getLocalComponent).mockImplementation(
        (name) => locals[name]
      );

      await linPulsarModuleFederation.init({ router, remotes, modules });

      expect(loadRemote).not.toHaveBeenCalled();
      expect(remoteModule.setup).toHaveBeenCalledTimes(1);
      expect(router.addRoute.mock.calls[0][0]).toMatchObject({
        name: 'local-route',
        path: '/local',
      });
      expect(setLocaleMessage).toHaveBeenCalledWith('en-US', {
        added: 'value',
        existing: 'kept',
      });
    });

    it('should reject when a component entry references an unregistered local component', async () => {
      stubFetch({
        ...config,
        lifecycleRemote: { type: 'component', component: 'missing' },
      });
      vi.mocked(localComponentService.getLocalComponent).mockReturnValue(
        undefined
      );

      await expect(
        linPulsarModuleFederation.init({ router, remotes, modules })
      ).rejects.toThrow('Local component "missing" is not registered');
    });

    it('should load a federated route component referenced by a string', async () => {
      stubFetch(config);
      const pageComponent = { name: 'RemotePage' };
      loadRemote.mockImplementation(async (remote) => {
        if (remote === 'testModule/lifecycle') {
          return { default: remoteModule };
        }
        if (remote === 'testModule/routes') {
          return {
            default: [{ path: '/test-module', component: 'testModule/Page' }],
          };
        }
        if (remote === 'testModule/Page') {
          return { default: pageComponent };
        }
        return { default: {} };
      });

      await linPulsarModuleFederation.init({ router, remotes, modules });

      const record = router.addRoute.mock.calls[0][0];
      await expect(record.component()).resolves.toBe(pageComponent);
      expect(loadRemote).toHaveBeenCalledWith('testModule/Page');
    });

    it('should resolve a route component through a config expression holding a component entry', async () => {
      stubFetch({
        ...config,
        options: { page: { type: 'component', component: 'localPage' } },
      });
      loadRemote.mockImplementation(async (remote) => {
        if (remote === 'testModule/lifecycle') {
          return { default: remoteModule };
        }
        if (remote === 'testModule/routes') {
          return {
            default: [
              { path: '/test-module', component: '{{ config.options.page }}' },
            ],
          };
        }
        return { default: {} };
      });
      const pageComponent = { name: 'LocalPage' };
      vi.mocked(localComponentService.getLocalComponent).mockReturnValue(
        pageComponent
      );

      await linPulsarModuleFederation.init({ router, remotes, modules });

      const record = router.addRoute.mock.calls[0][0];
      await expect(record.component()).resolves.toBe(pageComponent);
      expect(localComponentService.getLocalComponent).toHaveBeenCalledWith(
        'localPage'
      );
    });

    it('should reject a route component whose federated element exposes nothing', async () => {
      stubFetch(config);
      loadRemote.mockImplementation(async (remote) => {
        if (remote === 'testModule/lifecycle') {
          return { default: remoteModule };
        }
        if (remote === 'testModule/routes') {
          return {
            default: [{ path: '/test-module', component: 'testModule/Page' }],
          };
        }
        if (remote === 'testModule/Page') {
          return {};
        }
        return { default: {} };
      });

      await linPulsarModuleFederation.init({ router, remotes, modules });

      const record = router.addRoute.mock.calls[0][0];
      await expect(record.component()).rejects.toThrow('could not be loaded');
    });

    it('should register configured zones as components or federated plugins', async () => {
      stubFetch({
        ...config,
        zones: [
          { zone: 'header', component: 'LocalComponent' },
          { zone: 'footer', plugin: 'testModule/RemoteComponent' },
        ],
      });

      await linPulsarModuleFederation.init({ router, remotes, modules });

      const zoneStore = useLinPulsarZoneStore();
      expect(zoneStore.zones.header).toEqual([
        { type: 'component', component: 'LocalComponent', props: undefined },
      ]);
      expect(zoneStore.zones.footer).toEqual([
        {
          type: 'federated',
          plugin: 'testModule/RemoteComponent',
          props: undefined,
        },
      ]);
    });

    it('should register the zones of the extra zone files after the module zones', async () => {
      const files = {
        '/modules/test.json': {
          ...config,
          zones: [{ zone: 'header', component: 'ModuleComponent' }],
        },
        '/zones/a.json': [
          { zone: 'header', plugin: 'testModule/RemoteComponent' },
        ],
        '/zones/b.json': [
          { zone: 'footer', component: 'ExtraComponent', props: { a: 1 } },
        ],
      };
      vi.stubGlobal(
        'fetch',
        vi.fn(async (url) => ({ ok: true, url, json: async () => files[url] }))
      );

      await linPulsarModuleFederation.init({
        router,
        remotes,
        modules,
        extraZones: ['/zones/a.json', '/zones/b.json'],
      });

      const zoneStore = useLinPulsarZoneStore();
      expect(zoneStore.zones.header).toEqual([
        { type: 'component', component: 'ModuleComponent', props: undefined },
        {
          type: 'federated',
          plugin: 'testModule/RemoteComponent',
          props: undefined,
        },
      ]);
      expect(zoneStore.zones.footer).toEqual([
        { type: 'component', component: 'ExtraComponent', props: { a: 1 } },
      ]);
    });

    it('should skip an extra zone file that fails to load or holds invalid zone definitions', async () => {
      const errorSpy = vi
        .spyOn(globalThis.console, 'error')
        .mockImplementation(() => {});
      const files = {
        '/zones/missing.json': { ok: false },
        '/zones/object.json': { zone: 'x' },
        '/zones/invalid-entry.json': ['bad'],
        '/zones/no-zone.json': [{ component: 'ExtraComponent' }],
        '/zones/no-target.json': [{ zone: 'footer' }],
        '/zones/both-targets.json': [
          { zone: 'footer', plugin: 'testModule/X', component: 'Y' },
        ],
        '/zones/wrong-target-type.json': [
          { zone: 'footer', plugin: 'testModule/X', component: 1 },
        ],
        '/zones/valid.json': [{ zone: 'footer', component: 'ExtraComponent' }],
      };
      vi.stubGlobal(
        'fetch',
        vi.fn(async (url) =>
          url === '/zones/missing.json'
            ? { ok: false }
            : { ok: true, url, json: async () => files[url] }
        )
      );

      await linPulsarModuleFederation.init({
        router,
        remotes,
        modules: [],
        extraZones: Object.keys(files),
      });

      const zoneStore = useLinPulsarZoneStore();
      expect(zoneStore.zones).toEqual({
        footer: [
          { type: 'component', component: 'ExtraComponent', props: undefined },
        ],
      });
      expect(errorSpy).toHaveBeenCalledWith(
        '[LinPulsar Core] Failed to load file: /zones/missing.json (HTTP undefined)'
      );
      expect(errorSpy).toHaveBeenCalledWith(
        '[LinPulsar Core] Invalid content in file: /zones/object.json'
      );
    });

    it('should run the provided hook after the default phase runner', async () => {
      stubFetch(config);
      const configureHook = vi.fn(async () => ({ success: true }));

      await linPulsarModuleFederation.init({
        router,
        remotes,
        modules,
        hooks: { configure: configureHook },
      });

      expect(configureHook).toHaveBeenCalledWith(remoteModule, config, router);
      // The default configure runner still ran, before the hook.
      expect(remoteModule.configure).toHaveBeenCalledWith(config);
      expect(loadRemote).toHaveBeenCalledWith('testModule/routes');
      expect(remoteModule.configure.mock.invocationCallOrder[0]).toBeLessThan(
        configureHook.mock.invocationCallOrder[0]
      );
      // Phases without a hook keep their default behavior.
      expect(
        linPulsarModuleConfigurationService.registerModuleHostConfiguration
      ).toHaveBeenCalledWith(config);
      expect(remoteModule.postInit).toHaveBeenCalledWith(config);
    });
  });

  describe('Test function: init - ACL', () => {
    /**
     * Mocks the routes exposed by the test module.
     * @param routes - The routes returned by testModule/routes.
     */
    function stubRoutes(routes) {
      loadRemote.mockImplementation(async (remote) => {
        if (remote === 'testModule/lifecycle') {
          return { default: remoteModule };
        }
        if (remote === 'testModule/routes') {
          return { default: routes };
        }
        return { default: {} };
      });
    }

    /**
     * Initializes the module federation and returns the route guard it installed.
     * @returns The route guard given to router.beforeEach.
     */
    async function getRouteGuard() {
      stubFetch(config);
      await linPulsarModuleFederation.init({ router, remotes, modules });
      expect(router.beforeEach).toHaveBeenCalledTimes(1);
      return router.beforeEach.mock.calls[0][0];
    }

    it('should set the ACL rule of the module in the meta of its routes without rendering it', async () => {
      const acl = ['canSeeGroup', '{{ entity.id }}'];
      stubFetch({ ...config, acl });
      vi.mocked(nunjucksService.getNunjucksEnv).mockReturnValue({
        renderString: vi.fn((template) => `rendered(${template})`),
      });
      stubRoutes([
        {
          name: 'parent',
          path: '/parent',
          component: 'testModule/Page',
          meta: { title: 'title' },
          children: [
            { name: 'child', path: 'child', component: 'testModule/Child' },
          ],
        },
      ]);

      await linPulsarModuleFederation.init({ router, remotes, modules });

      const route = router.addRoute.mock.calls[0][0];
      expect(route.meta).toEqual({ title: 'rendered(title)', acl });
      expect(route.children[0].meta).toEqual({ acl });
    });

    it('should keep the ACL rule of the zone definitions on the zone entries', async () => {
      const acl = ['canManageGroup', '{{ entity.id }}'];
      stubFetch({
        ...config,
        zones: [
          { zone: 'header', component: 'LocalComponent', acl },
          { zone: 'footer', plugin: 'testModule/RemoteComponent', acl },
        ],
      });

      await linPulsarModuleFederation.init({ router, remotes, modules });

      const zoneStore = useLinPulsarZoneStore();
      expect(zoneStore.zones.header[0].acl).toEqual(acl);
      expect(zoneStore.zones.footer[0].acl).toEqual(acl);
    });

    it('should skip a module whose ACL rule or one of its zone ACL rules is not an array of strings', async () => {
      const errorSpy = vi
        .spyOn(globalThis.console, 'error')
        .mockImplementation(() => {});
      const files = {
        '/modules/acl-string.json': { ...config, acl: 'canSee' },
        '/modules/acl-number.json': { ...config, acl: ['canSee', 1] },
        '/modules/zone-acl.json': {
          ...config,
          zones: [{ zone: 'header', plugin: 'testModule/A', acl: 'canSee' }],
        },
      };
      vi.stubGlobal(
        'fetch',
        vi.fn(async (url) => ({ ok: true, url, json: async () => files[url] }))
      );

      await linPulsarModuleFederation.init({
        router,
        remotes,
        modules: Object.keys(files),
      });

      expect(loadRemote).not.toHaveBeenCalled();
      Object.keys(files).forEach((file) =>
        expect(errorSpy).toHaveBeenCalledWith(
          `[LinPulsar Core] Invalid content in file: ${file}`
        )
      );
    });

    it('should let a route through when none of the ACL rules of its records is refused', async () => {
      const guard = await getRouteGuard();

      const result = guard({
        fullPath: '/groups',
        matched: [{ meta: {} }, { meta: { acl: ['canAccessGroupTab'] } }],
      });

      expect(result).toBe(true);
      expect(router.resolve).not.toHaveBeenCalled();
    });

    it('should redirect a route refused by the ACL rule of one of its records to the redirection route', async () => {
      const guard = await getRouteGuard();
      router.resolve.mockReturnValue({
        fullPath: '/landing',
        matched: [{ meta: {} }],
      });

      const result = guard({
        fullPath: '/groups/1',
        matched: [{ meta: { acl: ['refused'] } }, { meta: {} }],
      });

      expect(router.resolve).toHaveBeenCalledWith('/landing');
      expect(result).toBe('/landing');
    });

    it('should cancel a refused navigation whose redirection route is refused too', async () => {
      const errorSpy = vi
        .spyOn(globalThis.console, 'error')
        .mockImplementation(() => {});
      const guard = await getRouteGuard();
      router.resolve.mockReturnValue({
        fullPath: '/landing',
        matched: [{ meta: { acl: ['refused'] } }],
      });

      const result = guard({
        fullPath: '/groups',
        matched: [{ meta: { acl: ['refused'] } }],
      });

      expect(result).toBe(false);
      expect(errorSpy).toHaveBeenCalled();
    });

    it('should cancel a refused navigation redirected to itself', async () => {
      vi.spyOn(globalThis.console, 'error').mockImplementation(() => {});
      const guard = await getRouteGuard();
      router.resolve.mockReturnValue({ fullPath: '/groups', matched: [] });

      const result = guard({
        fullPath: '/groups',
        matched: [{ meta: { acl: ['refused'] } }],
      });

      expect(result).toBe(false);
    });
  });
  describe('Test function: init - ACL file', () => {
    // Relative to the page, whose base is the project root: Node can only import file URLs, not http ones.
    const FIXTURES = 'tests/unit/lifecycle/fixtures';
    let base;
    let httpClient;
    let errorSpy;
    let userStore;

    beforeEach(() => {
      base = globalThis.document.createElement('base');
      base.href = pathToFileURL(`${process.cwd()}/`).href;
      globalThis.document.head.append(base);
      stubFetch(config);
      httpClient = { get: vi.fn(async () => ({ data: { superAdmin: true } })) };
      vi.mocked(getHttpClient).mockReturnValue(httpClient);
      errorSpy = vi
        .spyOn(globalThis.console, 'error')
        .mockImplementation(() => {});
      userStore = useLinPulsarUserStore();
      userStore.user.username = 'jdoe';
      userStore.setUserAttributes({ theme: 'dark' });
    });

    afterEach(() => {
      base.remove();
    });

    it('should merge the attributes returned by the setup of the ACL file into the user attributes and register its functions', async () => {
      await linPulsarModuleFederation.init({
        router,
        remotes,
        modules,
        aclFile: `${FIXTURES}/aclFile.js`,
      });

      expect(httpClient.get).toHaveBeenCalledWith('/me/permissions');
      expect(userStore.user.attributes).toEqual({
        theme: 'dark',
        permissions: { superAdmin: true },
        setupUser: 'jdoe',
      });
      expect(registerAclFunctions).toHaveBeenCalledWith({
        isSuperAdmin: expect.any(Function),
      });
      expect(errorSpy).not.toHaveBeenCalled();
    });

    it('should load the ACL file before the module lifecycle phases', async () => {
      // The permissions resolve on a later task, so a setup still pending when the phases start is detected.
      httpClient.get.mockImplementation(
        () =>
          new Promise((resolve) =>
            globalThis.setTimeout(
              () => resolve({ data: { superAdmin: true } }),
              0
            )
          )
      );
      let attributesAtSetup;
      remoteModule.setup.mockImplementation(async () => {
        attributesAtSetup = { ...userStore.user.attributes };
        return { success: true };
      });

      await linPulsarModuleFederation.init({
        router,
        remotes,
        modules,
        aclFile: `${FIXTURES}/aclFile.js`,
      });

      expect(attributesAtSetup.permissions).toEqual({ superAdmin: true });
      expect(registerAclFunctions).toHaveBeenCalledBefore(remoteModule.setup);
    });

    it('should register the functions of an ACL file without setup', async () => {
      await linPulsarModuleFederation.init({
        router,
        remotes,
        modules,
        aclFile: `${FIXTURES}/aclFileWithoutSetup.js`,
      });

      expect(registerAclFunctions).toHaveBeenCalledWith({
        isAuditor: expect.any(Function),
      });
      expect(userStore.user.attributes).toEqual({ theme: 'dark' });
      expect(httpClient.get).not.toHaveBeenCalled();
      expect(errorSpy).not.toHaveBeenCalled();
    });

    it('should load no ACL file when the aclFile option is not set', async () => {
      await linPulsarModuleFederation.init({ router, remotes, modules });

      expect(registerAclFunctions).not.toHaveBeenCalled();
      expect(userStore.user.attributes).toEqual({ theme: 'dark' });
      expect(errorSpy).not.toHaveBeenCalled();
    });

    it.each([
      'missing.js',
      'aclFileWithoutFunctions.js',
      'aclFileWithoutDefaultExport.js',
    ])(
      'should log the ACL file %s that cannot be used and go on with the app start',
      async (name) => {
        await linPulsarModuleFederation.init({
          router,
          remotes,
          modules,
          aclFile: `${FIXTURES}/${name}`,
        });

        expect(errorSpy).toHaveBeenCalledWith(
          `[LinPulsar Core] Failed to load ACL file: ${FIXTURES}/${name}`,
          expect.any(Error)
        );
        expect(registerAclFunctions).not.toHaveBeenCalled();
        expect(userStore.user.attributes).toEqual({ theme: 'dark' });
        expect(remoteModule.postInit).toHaveBeenCalled();
      }
    );

    it('should log an ACL file whose setup rejects and register none of its functions', async () => {
      await linPulsarModuleFederation.init({
        router,
        remotes,
        modules,
        aclFile: `${FIXTURES}/aclFileWithRejectedSetup.js`,
      });

      expect(errorSpy).toHaveBeenCalledWith(
        `[LinPulsar Core] Failed to load ACL file: ${FIXTURES}/aclFileWithRejectedSetup.js`,
        expect.any(Error)
      );
      expect(registerAclFunctions).not.toHaveBeenCalled();
      expect(userStore.user.attributes).toEqual({ theme: 'dark' });
      expect(remoteModule.postInit).toHaveBeenCalled();
    });
  });
});
