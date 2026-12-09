import kindsFile from '../../../shared/catalog/component-kinds.json';
import componentsFile from '../../../shared/catalog/components.json';
import {
  COMPONENT_KIND_IDS,
  type CatalogComponent,
  type CatalogGroup,
  type CatalogSection,
  type ComponentKindId,
  type KindDefinition,
  type ParamDefinition,
  type ParamValues,
} from './types';

export * from './types';

export const KINDS: KindDefinition[] = kindsFile.kinds as KindDefinition[];
export const GROUPS: CatalogGroup[] = componentsFile.groups;
export const SECTIONS: CatalogSection[] = componentsFile.sections;
export const COMPONENTS: CatalogComponent[] = componentsFile.components as CatalogComponent[];

const kindById = new Map<string, KindDefinition>(KINDS.map((k) => [k.id, k]));
const componentById = new Map<string, CatalogComponent>(COMPONENTS.map((c) => [c.id, c]));

/** Mục "basics" đại diện cho từng kind - dùng khi node không có componentId hợp lệ */
const basicComponentByKind = new Map<string, CatalogComponent>();
for (const component of COMPONENTS) {
  if (component.group === 'basics' && !basicComponentByKind.has(component.kind)) {
    basicComponentByKind.set(component.kind, component);
  }
}

export function isComponentKind(value: unknown): value is ComponentKindId {
  return typeof value === 'string' && (COMPONENT_KIND_IDS as readonly string[]).includes(value);
}

export function getKind(kind: ComponentKindId): KindDefinition {
  const definition = kindById.get(kind);
  if (!definition) {
    throw new Error(`Unknown component kind: ${kind}`);
  }
  return definition;
}

export function findComponent(componentId: string | undefined | null): CatalogComponent | undefined {
  return componentId ? componentById.get(componentId) : undefined;
}

export function getBasicComponent(kind: ComponentKindId): CatalogComponent {
  const component = basicComponentByKind.get(kind);
  if (!component) {
    throw new Error(`No basic catalog entry for kind: ${kind}`);
  }
  return component;
}

export function getIconName(component: CatalogComponent | undefined, kind: ComponentKindId): string {
  return component?.icon ?? getKind(kind).icon;
}

function clampParam(definition: ParamDefinition, value: number): number {
  let result = value;
  if (definition.integer) result = Math.round(result);
  if (result < definition.min) result = definition.min;
  if (definition.max !== undefined && result > definition.max) result = definition.max;
  return result;
}

/**
 * Trả về bộ tham số đầy đủ cho một kind: mặc định của kind, ghi đè bởi catalog, rồi bởi giá trị đã lưu.
 * Key lạ (không có trong schema của kind) bị loại bỏ, giá trị không phải số hữu hạn bị thay bằng mặc định.
 */
export function resolveParams(
  kind: ComponentKindId,
  component?: CatalogComponent,
  saved?: Record<string, unknown> | null
): ParamValues {
  const result: ParamValues = {};
  for (const definition of getKind(kind).params) {
    const candidates = [saved?.[definition.key], component?.params?.[definition.key], definition.default];
    const picked = candidates.find((v): v is number => typeof v === 'number' && Number.isFinite(v));
    result[definition.key] = clampParam(definition, picked ?? definition.default);
  }
  return result;
}

/** Ép một giá trị người dùng nhập về miền hợp lệ của tham số */
export function sanitizeParam(kind: ComponentKindId, key: string, value: number): number | undefined {
  const definition = getKind(kind).params.find((p) => p.key === key);
  if (!definition || !Number.isFinite(value)) return undefined;
  return clampParam(definition, value);
}

/** Kiểm tra tính nhất quán của catalog - gọi trong test hoặc lúc dev */
export function validateCatalog(): string[] {
  const errors: string[] = [];
  const kindIds = new Set<string>(COMPONENT_KIND_IDS);
  const groupIds = new Set(GROUPS.map((g) => g.id));
  const sectionIds = new Set(SECTIONS.map((s) => s.id));
  const seen = new Set<string>();

  for (const kind of KINDS) {
    if (!kindIds.has(kind.id)) errors.push(`kinds: "${kind.id}" không có trong COMPONENT_KIND_IDS`);
  }
  for (const id of COMPONENT_KIND_IDS) {
    if (!kindById.has(id)) errors.push(`kinds: thiếu định nghĩa cho "${id}"`);
    else if (!basicComponentByKind.has(id)) errors.push(`components: thiếu mục basics cho kind "${id}"`);
  }
  for (const component of COMPONENTS) {
    if (seen.has(component.id)) errors.push(`components: trùng id "${component.id}"`);
    seen.add(component.id);
    const kind = kindById.get(component.kind);
    if (!kind) {
      errors.push(`components: "${component.id}" dùng kind lạ "${component.kind}"`);
      continue;
    }
    if (!groupIds.has(component.group)) errors.push(`components: "${component.id}" dùng group lạ "${component.group}"`);
    if (!sectionIds.has(component.section)) errors.push(`components: "${component.id}" dùng section lạ "${component.section}"`);
    const paramKeys = new Set(kind.params.map((p) => p.key));
    for (const key of Object.keys(component.params ?? {})) {
      if (!paramKeys.has(key)) errors.push(`components: "${component.id}" ghi đè tham số lạ "${key}"`);
    }
  }
  return errors;
}
