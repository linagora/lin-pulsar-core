import nunjucks from 'nunjucks';
import { createPinia, setActivePinia } from 'pinia';
import { useLinPulsarAcl } from 'src/composables/useLinPulsarAcl';
import {
  getAclFunction,
  registerAclFallbackRedirect,
  registerAclFunctions,
} from 'src/services/aclService';
import * as piniaStoreService from 'src/services/piniaStoreService';
import { useLinPulsarUiStore } from 'src/stores/linPulsarUiStore';
import { useLinPulsarUserStore } from 'src/stores/linPulsarUserStore';
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

const mockEnv = vi.hoisted(() => ({ current: null }));

vi.mock('src/services/nunjucksService', () => ({
  getNunjucksEnv: () => {
    if (!mockEnv.current) {
      throw new Error(
        '[LinPulsar Core] Nunjucks environment is not initialized.'
      );
    }
    return mockEnv.current;
  },
}));

vi.mock('src/services/piniaStoreService', () => ({
  getPiniaStore: vi.fn(),
  setPiniaStore: vi.fn(),
}));

describe('Test composable: useLinPulsarAcl', () => {
  const defaultHasRole = getAclFunction('hasRole');
  let userStore;
  let uiStore;
  let errorSpy;

  beforeAll(() => {
    mockEnv.current = new nunjucks.Environment();
  });

  beforeEach(() => {
    const pinia = createPinia();
    setActivePinia(pinia);
    vi.mocked(piniaStoreService.getPiniaStore).mockReturnValue(pinia);
    userStore = useLinPulsarUserStore();
    userStore.user.username = 'jdoe';
    userStore.user.roles = ['GROUPS_ADMIN'];
    uiStore = useLinPulsarUiStore();
    errorSpy = vi
      .spyOn(globalThis.console, 'error')
      .mockImplementation(() => {});
    // Each test registers its functions again, which logs an override warning.
    vi.spyOn(globalThis.console, 'warn').mockImplementation(() => {});
    registerAclFunctions({
      allow: () => true,
      deny: () => false,
      isEntity: ({ entity }, id) => entity.id === id,
      isOwner: ({ user, entity }) => entity.owner === user.username,
      fail: () => {
        throw new Error('failure');
      },
      async: async () => false,
      noResult: () => undefined,
      hasRole: defaultHasRole,
    });
  });

  afterEach(() => {
    registerAclFallbackRedirect('/');
    vi.restoreAllMocks();
  });

  describe('Test function: isAllowed', () => {
    it('should allow an element without rule or with an empty rule', () => {
      const { isAllowed } = useLinPulsarAcl();

      expect(isAllowed(undefined)).toBe(true);
      expect(isAllowed([])).toBe(true);
    });

    it('should return the result of the function of the rule', () => {
      const { isAllowed } = useLinPulsarAcl();

      expect(isAllowed(['allow'])).toBe(true);
      expect(isAllowed(['deny'])).toBe(false);
    });

    it('should negate the result of a function prefixed with !', () => {
      const { isAllowed } = useLinPulsarAcl();

      expect(isAllowed(['!allow'])).toBe(false);
      expect(isAllowed(['!deny'])).toBe(true);
    });

    it('should refuse and log an unknown function, even negated', () => {
      const { isAllowed } = useLinPulsarAcl();

      expect(isAllowed(['unknown'])).toBe(false);
      expect(isAllowed(['!unknown'])).toBe(false);
      expect(errorSpy).toHaveBeenCalledWith(
        '[LinPulsar Core] Unknown ACL function: unknown'
      );
    });

    it('should refuse and log a function throwing an error, even negated', () => {
      const { isAllowed } = useLinPulsarAcl();

      expect(isAllowed(['fail'])).toBe(false);
      expect(isAllowed(['!fail'])).toBe(false);
      expect(errorSpy).toHaveBeenCalledTimes(2);
      expect(errorSpy).toHaveBeenCalledWith(
        '[LinPulsar Core] ACL function failed: fail',
        expect.objectContaining({ message: 'failure' })
      );
    });

    it.each(['async', 'noResult'])(
      'should refuse and log the function %s that does not return a boolean, even negated',
      (name) => {
        const { isAllowed } = useLinPulsarAcl();

        expect(isAllowed([name])).toBe(false);
        expect(isAllowed([`!${name}`])).toBe(false);
        expect(errorSpy).toHaveBeenCalledTimes(2);
        expect(errorSpy).toHaveBeenCalledWith(
          `[LinPulsar Core] ACL function failed: ${name}`,
          expect.any(TypeError)
        );
      }
    );

    it('should let the error of an argument with a template syntax error propagate', () => {
      const { isAllowed } = useLinPulsarAcl();

      expect(() =>
        isAllowed(['isEntity', '{{ entity.id }'], { id: 'g1' })
      ).toThrow();
    });

    it('should render the arguments with the entity and the user', () => {
      const { isAllowed } = useLinPulsarAcl();

      expect(isAllowed(['isEntity', '{{ entity.id }}'], { id: 'g1' })).toBe(
        true
      );
      expect(isAllowed(['isEntity', '{{ user.username }}'], { id: 'g1' })).toBe(
        false
      );
      expect(
        isAllowed(['isEntity', '{{ user.username }}'], { id: 'jdoe' })
      ).toBe(true);
    });

    it('should give the entity and the user to the function', () => {
      const { isAllowed } = useLinPulsarAcl();

      expect(isAllowed(['isOwner'], { owner: 'jdoe' })).toBe(true);
      expect(isAllowed(['isOwner'], { owner: 'other' })).toBe(false);
      expect(isAllowed(['isOwner'], null)).toBe(false);
    });

    it('should evaluate the default hasRole function with the token roles', () => {
      const { isAllowed } = useLinPulsarAcl();

      expect(isAllowed(['hasRole', 'GROUPS_ADMIN'])).toBe(true);
      expect(isAllowed(['hasRole', 'ACCOUNTS_ADMIN', 'GROUPS_ADMIN'])).toBe(
        true
      );
      expect(isAllowed(['hasRole', 'ACCOUNTS_ADMIN'])).toBe(false);
    });

    it('should not read the Nunjucks environment for a rule without argument', () => {
      mockEnv.current = null;
      const { isAllowed } = useLinPulsarAcl();

      try {
        expect(isAllowed(['allow'])).toBe(true);
      } finally {
        mockEnv.current = new nunjucks.Environment();
      }
    });
  });

  describe('Test function: isActionAllowed', () => {
    it('should apply a rule given as an array to every type', () => {
      const { isActionAllowed } = useLinPulsarAcl();

      expect(isActionAllowed(['deny'], 'create')).toBe(false);
      expect(isActionAllowed(['deny'], 'delete')).toBe(false);
    });

    it('should apply the rule of the type, or the default rule', () => {
      const { isActionAllowed } = useLinPulsarAcl();
      const acl = { default: ['deny'], delete: ['allow'], update: [] };

      expect(isActionAllowed(acl, 'delete')).toBe(true);
      expect(isActionAllowed(acl, 'update')).toBe(true);
      expect(isActionAllowed(acl, 'create')).toBe(false);
    });

    it('should not restrict a type without key and without default rule', () => {
      const { isActionAllowed } = useLinPulsarAcl();

      expect(isActionAllowed({ delete: ['deny'] }, 'create')).toBe(true);
      expect(isActionAllowed(undefined, 'create')).toBe(true);
    });

    it('should evaluate the rule with the entity', () => {
      const { isActionAllowed } = useLinPulsarAcl();
      const acl = { default: ['isEntity', '{{ entity.id }}'] };

      expect(isActionAllowed(acl, 'delete', { id: 'g1' })).toBe(true);
    });
  });

  describe('Test function: resolveRedirect', () => {
    it('should return the path of the first navigation menu item allowed for the user', () => {
      uiStore.addMainNavigationMenuItems(
        { id: 'a', labelKey: 'a', path: '/accounts', acl: ['deny'] },
        { id: 'g', labelKey: 'g', path: '/groups', acl: ['allow'] },
        { id: 'r', labelKey: 'r', path: '/roles' }
      );
      const { resolveRedirect } = useLinPulsarAcl();

      expect(resolveRedirect()).toBe('/groups');
    });

    it('should return a navigation menu item without rule', () => {
      uiStore.addMainNavigationMenuItems(
        { id: 'a', labelKey: 'a', path: '/accounts', acl: ['deny'] },
        { id: 'r', labelKey: 'r', path: '/roles' }
      );
      const { resolveRedirect } = useLinPulsarAcl();

      expect(resolveRedirect()).toBe('/roles');
    });

    it('should return the root route when no navigation menu item is allowed and no fallback is registered', () => {
      uiStore.addMainNavigationMenuItems({
        id: 'a',
        labelKey: 'a',
        path: '/accounts',
        acl: ['deny'],
      });
      const { resolveRedirect } = useLinPulsarAcl();

      expect(resolveRedirect()).toBe('/');
    });

    it('should return the registered fallback route', () => {
      registerAclFallbackRedirect({ name: 'home' });
      const { resolveRedirect } = useLinPulsarAcl();

      expect(resolveRedirect()).toEqual({ name: 'home' });
    });

    it('should compute the fallback route from the current user', () => {
      registerAclFallbackRedirect((user) => `/accounts/${user.username}`);
      const { resolveRedirect } = useLinPulsarAcl();

      expect(resolveRedirect()).toBe('/accounts/jdoe');
    });
  });
});
