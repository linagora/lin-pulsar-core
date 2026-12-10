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

import type { RouteLocationRaw } from 'vue-router';
import {
  getAclFallbackRedirect,
  getAclFunction,
  resolveAcl,
} from '../services/aclService';
import { useLinPulsarUiStore } from '../stores/linPulsarUiStore';
import { useLinPulsarUserStore } from '../stores/linPulsarUserStore';
import type { AclConfig, AclContext, AclRule } from '../types/acl';
import { useNunjucks } from './useNunjucks';

/**
 * Evaluates the ACL rules of the pages, zones and components for the current user.
 *
 * The stores and the Nunjucks environment are only read when a rule is evaluated, so that an element without ACL rule
 * needs none of them.
 * @returns Functions evaluating a rule, the rule of an action type, and the route where a refused user is redirected.
 */
export function useLinPulsarAcl() {
  /**
   * Renders the arguments of an ACL rule as Nunjucks templates with the evaluation context.
   * @param templates - The arguments of the rule.
   * @param context - The evaluation context.
   * @returns The rendered arguments, without reading the Nunjucks environment when there is none.
   */
  function renderArguments(templates: string[], context: AclContext): string[] {
    if (templates.length === 0) {
      return [];
    }
    const { renderString } = useNunjucks();
    return templates.map((template) =>
      renderString(template, context as unknown as Record<string, unknown>)
    );
  }

  /**
   * Evaluates an ACL rule for the current user.
   *
   * The arguments of the rule are rendered as Nunjucks templates with `{ user, entity }` before being given to the
   * function. An unknown function, a function throwing an error, or a function not returning a boolean refuses access,
   * even negated, and logs an error.
   * @param acl - The rule, or `undefined` when the element is not restricted.
   * @param entity - The entity the element is displayed for.
   * @returns Whether the element is allowed: always `true` without rule or with an empty rule.
   * @throws {Error} When an argument cannot be rendered.
   */
  function isAllowed(
    acl?: AclRule,
    entity?: Record<string, unknown> | null
  ): boolean {
    if (!acl?.length) {
      return true;
    }
    const [rawName, ...templates] = acl;
    const negate = rawName.startsWith('!');
    const name = negate ? rawName.slice(1) : rawName;
    const aclFunction = getAclFunction(name);

    if (!aclFunction) {
      console.error(`[LinPulsar Core] Unknown ACL function: ${name}`);
      return false;
    }

    const context: AclContext = {
      user: useLinPulsarUserStore().user,
      entity: entity ?? {},
    };

    const args = renderArguments(templates, context);

    try {
      // Checked at runtime: the functions of the ACL file are untyped, and an async function returns a Promise.
      const allowed: unknown = aclFunction(context, ...args);
      if (typeof allowed !== 'boolean') {
        throw new TypeError(
          `[LinPulsar Core] An ACL function must return a boolean, not ${String(allowed)}.`
        );
      }
      return negate ? !allowed : allowed;
    } catch (error) {
      console.error(`[LinPulsar Core] ACL function failed: ${name}`, error);
      return false;
    }
  }

  /**
   * Evaluates the rule applying to an action type of a component.
   * @param acl - The ACL of the component: a rule for all its actions, or a rule per ACL type.
   * @param type - The ACL type of the action.
   * @param entity - The entity the component is displayed for.
   * @returns Whether the action is allowed.
   */
  function isActionAllowed(
    acl: AclConfig | undefined,
    type: string,
    entity?: Record<string, unknown> | null
  ): boolean {
    return isAllowed(resolveAcl(acl, type), entity);
  }

  /**
   * Returns the route where a user is redirected when access is refused: the first item of the main navigation menu
   * allowed for the user, or the registered fallback redirect.
   * @returns The route to redirect to.
   */
  function resolveRedirect(): RouteLocationRaw {
    const firstItem = useLinPulsarUiStore().mainNavigationItems.find((item) =>
      isAllowed(item.acl)
    );
    if (firstItem) {
      return firstItem.path;
    }
    const fallback = getAclFallbackRedirect();
    return typeof fallback === 'function'
      ? fallback(useLinPulsarUserStore().user)
      : fallback;
  }

  return { isAllowed, isActionAllowed, resolveRedirect };
}
