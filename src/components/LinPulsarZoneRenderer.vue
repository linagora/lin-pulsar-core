<!--
  Copyright (C) 2026 Linagora

  This program is free software: you can redistribute it and/or modify it under the terms of the GNU Affero General
  Public License as published by the Free Software Foundation, either version 3 of the License, or (at your option)
  any later version, provided you comply with the Additional Terms applicable for LinOpenFactory software by
  LINAGORA pursuant to Section 7 of the GNU Affero General Public License, subsections (b), (c), and (e), pursuant to
  which these Appropriate Legal Notices must notably (i) retain the display of the "LinOpenFactory™" trademark/logo at the top
  of the interface window, the display of the “You are using the Open Source and free version of LinOpenFactory™, powered by
  Linagora © 2009–2026. Contribute to LinOpenFactory R&D by subscribing to an Enterprise offer!” infobox and in the e-mails
  sent with the Program, notice appended to any type of outbound messages (e.g. e-mail and meeting requests) as well
  as in the LinOpenFactory user interface, (ii) retain all hypertext links between LinOpenFactory
  and https://linid.org/, as well as between LINAGORA and LINAGORA.com, and (iii) refrain from infringing LINAGORA
  intellectual property rights over its trademarks and commercial brands. Other Additional Terms apply, see
  <http://www.linagora.com/licenses/> for more details.

  This program is distributed in the hope that it will be useful, but WITHOUT ANY WARRANTY; without even the implied
  warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the GNU Affero General Public License for more
  details.

  You should have received a copy of the GNU Affero General Public License and its applicable Additional Terms for
  LinOpenFactory along with this program. If not, see <http://www.gnu.org/licenses/> for the GNU Affero
  General Public License version 3 and <http://www.linagora.com/licenses/> for the Additional Terms applicable to the
  LinOpenFactory software.
-->

<template>
  <component
    :is="entry.component"
    v-for="entry in components"
    :key="entry.key"
    v-bind="{ ...$attrs, ...entityAttrs, ...entry.props }"
  />
  <slot v-if="components.length === 0" />
</template>

<script lang="ts" setup>
import { computed, toRaw } from 'vue';
import { useLinPulsarAcl } from '../composables/useLinPulsarAcl';
import { toAclEntity } from '../services/aclService';
import { loadAsyncComponent } from '../services/federationService';
import { resolveLocalComponent } from '../services/localComponentService';
import { useLinPulsarZoneStore } from '../stores/linPulsarZoneStore';
import type {
  LinPulsarZoneEntry,
  LinPulsarZoneResolvedEntry,
} from '../types/linPulsarZone';

defineOptions({
  inheritAttrs: false,
});

const props = defineProps<{
  /**
   *  The zone identifier where to render components.
   */
  zone: string;
  /**
   * The entity the zone is rendered for, given to every rendered component and to the ACL rules of the entries. It
   * can be any value, such as an item of a column: the ACL rules receive it only when it is an object.
   */
  entity?: unknown;
}>();
const linPulsarZoneStore = useLinPulsarZoneStore();
const { isAllowed } = useLinPulsarAcl();

/**
 * Components already resolved for the entries of the store, so that a new evaluation of the ACL rules, for example
 * when the entity is loaded, keeps the rendered components instead of loading and mounting them again. Only the
 * component is kept: the props are read from the entry of the store at each rendering, so that a change of the props
 * updates the rendered component.
 */
const resolvedComponents = new WeakMap<
  LinPulsarZoneEntry,
  LinPulsarZoneResolvedEntry['component']
>();

/**
 * Resolves the component of a zone entry, once per entry.
 * @param entry - The zone entry to resolve.
 * @returns The component to render.
 */
function resolveComponent(
  entry: LinPulsarZoneEntry
): LinPulsarZoneResolvedEntry['component'] {
  const rawEntry = toRaw(entry);
  let component = resolvedComponents.get(rawEntry);

  if (!component) {
    component =
      rawEntry.type === 'federated'
        ? loadAsyncComponent(rawEntry.plugin)
        : resolveLocalComponent(rawEntry.component);
    resolvedComponents.set(rawEntry, component);
  }

  return component;
}

/**
 * The `entity` attribute given to the rendered components, only when the zone received one.
 */
const entityAttrs = computed(() =>
  props.entity === undefined ? {} : { entity: props.entity }
);

/**
 * The entity given to the ACL rules of the entries: the entity of the zone when it is an object, otherwise none.
 */
const aclEntity = computed(() => toAclEntity(props.entity));

/**
 * A resolved zone entry, keyed by its position in the zone.
 */
interface KeyedZoneEntry extends LinPulsarZoneResolvedEntry {
  /** Position of the entry in the zone, used as rendering key. */
  key: number;
}

/**
 * The entries of the zone allowed by their ACL rule, keyed by their position in the zone.
 */
const components = computed<KeyedZoneEntry[]>(() =>
  (linPulsarZoneStore.zones[props.zone] || [])
    .map((entry, key) => ({ entry, key }))
    .filter(({ entry }) => isAllowed(entry.acl, aclEntity.value))
    .map(({ entry, key }) => ({
      component: resolveComponent(entry),
      props: entry.props,
      key,
    }))
);
</script>
