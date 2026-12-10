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

import type { AxiosInstance } from 'axios';
import type { RouteLocationRaw } from 'vue-router';
import type { LinPulsarUser } from './linPulsarUser';

/**
 * Context given to an ACL function when a rule is evaluated.
 */
export interface AclContext {
  /** The current user, as held by the user store, with its attributes. */
  user: LinPulsarUser;
  /** The entity the element is displayed for, or an empty object when there is none (pages, menu items). */
  entity: Record<string, unknown>;
}

/**
 * Function deciding whether the current user is allowed to see or use an element.
 *
 * It receives the context of the evaluation, then the arguments of the rule, rendered as Nunjucks templates with
 * `{ user, entity }`. It must be synchronous and only read the context, as it runs at each rendering.
 */
export type AclFunction = (context: AclContext, ...args: string[]) => boolean;

/**
 * Default export of the ACL file loaded by `linPulsarModuleFederation.init()` through its `aclFile` option.
 *
 * The file is a plain JavaScript module that imports nothing: it only exports plain objects and functions.
 */
export interface AclFile {
  /**
   * Optional function run once at startup, before the module lifecycle phases. The object it returns is merged into
   * the user attributes.
   */
  setup?: (context: {
    /** The current user, as held by the user store. */
    user: LinPulsarUser;
    /** The shared HTTP client. */
    httpClient: AxiosInstance;
  }) => Promise<Record<string, unknown>> | Record<string, unknown>;

  /** The ACL functions of the file, indexed by the name used in the rules. */
  functions: Record<string, AclFunction>;
}

/**
 * Route where a user is redirected when access is refused and no navigation menu item is allowed: a route, or a
 * function computing it from the current user.
 */
export type AclRedirect =
  RouteLocationRaw | ((user: LinPulsarUser) => RouteLocationRaw);

/**
 * ACL rule: the name of a registered ACL function, optionally prefixed with `!` to negate its result, followed by the
 * arguments of the function, e.g. `["canManageGroup", "{{ entity.id }}"]`. An empty rule means no restriction.
 */
export type AclRule = string[];

/**
 * ACL of the actions of a component, by ACL type of the component. A type without key takes the `default` rule; a
 * type without key and without `default` is not restricted.
 */
export type AclMap = {
  /** Rule of the action types without key. */
  default?: AclRule;
} & Record<string, AclRule | undefined>;

/**
 * ACL of the actions of a component: a rule applied to all its actions, or a rule per ACL type.
 */
export type AclConfig = AclRule | AclMap;
