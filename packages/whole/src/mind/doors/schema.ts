import type { Schema } from './types';

/** null when the value fits, otherwise where it doesn't. */
export function misfit(schema: Schema, value: unknown, at = 'input'): string | null {
  switch (schema.type) {
    case 'string':
      if (typeof value !== 'string') return `${at}: not a string`;
      if (value.length > schema.maxLength) return `${at}: longer than ${schema.maxLength}`;
      if (schema.enum && !schema.enum.includes(value)) return `${at}: not one of the choices`;
      return null;
    case 'integer':
      if (typeof value !== 'number' || !Number.isInteger(value)) return `${at}: not a whole number`;
      if (value < schema.minimum || value > schema.maximum)
        return `${at}: outside ${schema.minimum} to ${schema.maximum}`;
      return null;
    case 'boolean':
      return typeof value === 'boolean' ? null : `${at}: not yes or no`;
    case 'array': {
      if (!Array.isArray(value)) return `${at}: not a list`;
      if (value.length > schema.maxItems) return `${at}: more than ${schema.maxItems}`;
      for (let i = 0; i < value.length; i += 1) {
        const bad = misfit(schema.items, value[i], `${at}[${i}]`);
        if (bad) return bad;
      }
      return null;
    }
    case 'object': {
      if (typeof value !== 'object' || value === null || Array.isArray(value))
        return `${at}: not an object`;
      const given = value as Record<string, unknown>;
      for (const key of Object.keys(given)) {
        if (!Object.hasOwn(schema.properties, key)) return `${at}.${key}: not a key of this door`;
      }
      for (const key of schema.required) {
        if (!Object.hasOwn(given, key)) return `${at}.${key}: missing`;
      }
      for (const [key, inner] of Object.entries(schema.properties)) {
        if (!Object.hasOwn(given, key)) continue;
        const bad = misfit(inner, given[key], `${at}.${key}`);
        if (bad) return bad;
      }
      return null;
    }
  }
}
