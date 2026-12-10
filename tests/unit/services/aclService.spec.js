import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

describe('Test service: aclService', () => {
  let aclService;

  beforeEach(async () => {
    vi.resetModules();
    aclService = await import('src/services/aclService');
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  /**
   * Builds the evaluation context of a user holding the given token roles.
   * @param roles - The token roles of the user.
   * @returns The evaluation context.
   */
  const contextOf = (roles) => ({
    user: { username: 'user', email: '', fullName: '', roles },
    entity: {},
  });

  describe('Test function: hasRole', () => {
    it('should allow a user holding the given role', () => {
      const hasRole = aclService.getAclFunction('hasRole');

      expect(hasRole(contextOf(['ADMIN']), 'ADMIN')).toBe(true);
    });

    it('should allow a user holding one of several given roles', () => {
      const hasRole = aclService.getAclFunction('hasRole');

      expect(hasRole(contextOf(['AUDITOR']), 'ADMIN', 'AUDITOR')).toBe(true);
    });

    it('should refuse a user holding none of the given roles', () => {
      const hasRole = aclService.getAclFunction('hasRole');

      expect(hasRole(contextOf(['USER']), 'ADMIN', 'AUDITOR')).toBe(false);
    });
  });

  describe('Test function: registerAclFunctions', () => {
    it('should make the functions available under their names', () => {
      const canEdit = vi.fn(() => true);

      aclService.registerAclFunctions({ canEdit });

      expect(aclService.getAclFunction('canEdit')).toBe(canEdit);
      expect(aclService.getAclFunction('hasRole')).toBeTypeOf('function');
    });

    it('should override an already registered function', () => {
      vi.spyOn(globalThis.console, 'warn').mockImplementation(() => {});
      const hasRole = vi.fn(() => false);

      aclService.registerAclFunctions({ hasRole });

      expect(aclService.getAclFunction('hasRole')).toBe(hasRole);
    });

    it('should warn when an already registered function is overridden', () => {
      const warnSpy = vi
        .spyOn(globalThis.console, 'warn')
        .mockImplementation(() => {});

      aclService.registerAclFunctions({ hasRole: vi.fn(() => false) });

      expect(warnSpy).toHaveBeenCalledOnce();
      expect(warnSpy).toHaveBeenCalledWith(
        '[LinPulsar Core] ACL function overridden: hasRole'
      );
    });

    it('should not warn when a new function is registered', () => {
      const warnSpy = vi
        .spyOn(globalThis.console, 'warn')
        .mockImplementation(() => {});

      aclService.registerAclFunctions({ canEdit: vi.fn(() => true) });

      expect(warnSpy).not.toHaveBeenCalled();
    });
  });

  describe('Test function: getAclFunction', () => {
    it('should return undefined for an unknown name', () => {
      expect(aclService.getAclFunction('unknown')).toBeUndefined();
    });

    it('should not resolve a name against the prototype chain', () => {
      expect(aclService.getAclFunction('toString')).toBeUndefined();
    });
  });

  describe('Test function: registerAclFallbackRedirect', () => {
    it('should redirect to the root route by default', () => {
      expect(aclService.getAclFallbackRedirect()).toBe('/');
    });

    it('should replace the fallback redirect', () => {
      const redirect = (user) => `/accounts/${user.username}`;

      aclService.registerAclFallbackRedirect(redirect);

      expect(aclService.getAclFallbackRedirect()).toBe(redirect);
    });
  });

  describe('Test function: resolveAcl', () => {
    it('should return undefined without ACL', () => {
      expect(aclService.resolveAcl(undefined, 'delete')).toBeUndefined();
    });

    it('should apply a rule given as an array to every type', () => {
      const rule = ['canManageGroup', '{{ entity.id }}'];

      expect(aclService.resolveAcl(rule, 'create')).toBe(rule);
      expect(aclService.resolveAcl(rule, 'delete')).toBe(rule);
    });

    it('should return the rule of the type when it has a key', () => {
      const acl = { default: ['canManageGroup'], delete: ['isAdmin'] };

      expect(aclService.resolveAcl(acl, 'delete')).toEqual(['isAdmin']);
    });

    it('should return the default rule for a type without key', () => {
      const acl = { default: ['canManageGroup'], delete: ['isAdmin'] };

      expect(aclService.resolveAcl(acl, 'create')).toEqual(['canManageGroup']);
    });

    it('should return the default rule for a type set to undefined', () => {
      const acl = { default: ['canManageGroup'], delete: undefined };

      expect(aclService.resolveAcl(acl, 'delete')).toEqual(['canManageGroup']);
    });

    it('should return an empty rule set for a type, even with a default rule', () => {
      const acl = { default: ['canManageGroup'], update: [] };

      expect(aclService.resolveAcl(acl, 'update')).toEqual([]);
    });

    it('should return undefined for a type without key and without default rule', () => {
      expect(
        aclService.resolveAcl({ delete: ['isAdmin'] }, 'create')
      ).toBeUndefined();
    });
  });

  describe('Test function: toAclEntity', () => {
    it('should return an object as is', () => {
      const entity = { id: '1' };

      expect(aclService.toAclEntity(entity)).toBe(entity);
    });

    it.each([[undefined], [null], ['value'], [1], [['item']]])(
      'should return undefined for %j',
      (value) => {
        expect(aclService.toAclEntity(value)).toBeUndefined();
      }
    );
  });
});
