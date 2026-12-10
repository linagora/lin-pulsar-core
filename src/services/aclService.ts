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

import type {
  AclConfig,
  AclFunction,
  AclRedirect,
  AclRule,
} from '../types/acl';

/**
 * ACL functions available to the ACL rules, indexed by the name used in the rules.
 */
const aclFunctions: Record<string, AclFunction> = {
  /**
   * Allows the users holding at least one of the given roles of their token.
   * @param context - The evaluation context, holding the current user.
   * @param roles - The accepted roles.
   * @returns Whether the user holds one of the roles.
   */
  hasRole: (context, ...roles) =>
    roles.some((role) => context.user.roles.includes(role)),
};

/**
 * Route where a user is redirected when access is refused and no navigation menu item is allowed.
 */
let aclFallbackRedirect: AclRedirect = '/';

/**
 * Makes ACL functions available to the ACL rules, under the given names.
 *
 * Registering an already known name, `hasRole` included, overrides the previous function and logs a warning.
 * @param functions - The ACL functions, indexed by the name used in the rules.
 */
export function registerAclFunctions(
  functions: Record<string, AclFunction>
): void {
  Object.keys(functions)
    .filter((name) => Object.hasOwn(aclFunctions, name))
    .forEach((name) =>
      console.warn(`[LinPulsar Core] ACL function overridden: ${name}`)
    );
  Object.assign(aclFunctions, functions);
}

/**
 * Returns the ACL function registered under the given name, if any.
 *
 * Only registered names are looked up: a name such as `toString` is not resolved against the prototype chain.
 * @param name - The name of the ACL function, without negation prefix.
 * @returns The ACL function, or `undefined` when unknown.
 */
export function getAclFunction(name: string): AclFunction | undefined {
  return Object.hasOwn(aclFunctions, name) ? aclFunctions[name] : undefined;
}

/**
 * Sets the route where a user is redirected when access is refused and no navigation menu item is allowed.
 * @param redirect - A route, or a function computing it from the current user. Defaults to `/`.
 */
export function registerAclFallbackRedirect(redirect: AclRedirect): void {
  aclFallbackRedirect = redirect;
}

/**
 * Returns the route where a user is redirected when access is refused and no navigation menu item is allowed.
 * @returns The registered fallback redirect, `/` by default.
 */
export function getAclFallbackRedirect(): AclRedirect {
  return aclFallbackRedirect;
}

/**
 * Returns the entity given to the ACL rules for a value of any type, such as the `entity` of a zone, which can be an
 * item of a column.
 * @param value - The value an element is displayed for.
 * @returns The value when it is an object other than an array, otherwise `undefined`.
 */
export function toAclEntity(
  value: unknown
): Record<string, unknown> | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

/**
 * Returns the rule applying to an action type of a component.
 *
 * A rule given as an array applies to every action type. A rule per type takes the rule of the type, or the `default`
 * rule when the type has no key or an `undefined` rule. An empty rule (`[]`) means no restriction, even when a
 * `default` rule is set.
 * @param acl - The ACL of the component, if any.
 * @param type - The ACL type of the action.
 * @returns The rule of the action type, or `undefined` when the action is not restricted.
 */
export function resolveAcl(
  acl: AclConfig | undefined,
  type: string
): AclRule | undefined {
  if (!acl || Array.isArray(acl)) {
    return acl;
  }
  return acl[type] ?? acl.default;
}
