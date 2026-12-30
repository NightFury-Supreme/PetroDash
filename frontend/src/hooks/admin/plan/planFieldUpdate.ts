const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function updatePlanField<T extends object>(
  prev: T,
  field: string,
  value: string | number | boolean | string[] | null
): T {
  const parts = field.split('.');
  if (parts.some((p) => FORBIDDEN_KEYS.has(p))) {
    return prev;
  }

  const root = Object.assign({}, prev) as Record<string, unknown>;
  if (parts.length === 1) {
    root[parts[0]] = value;
    return root as T;
  }

  if (parts.length === 2) {
    const [parent, child] = parts;
    const currentParent = isRecord(root[parent]) ? root[parent] : {};
    root[parent] = { ...currentParent, [child]: value };
    return root as T;
  }

  if (parts.length === 3) {
    const [parent, child, grandchild] = parts;
    const currentParent = isRecord(root[parent]) ? root[parent] : {};
    const currentChild = isRecord(currentParent[child]) ? currentParent[child] : {};
    root[parent] = {
      ...currentParent,
      [child]: {
        ...currentChild,
        [grandchild]: value,
      },
    };
    return root as T;
  }

  return prev;
}
