import en from './en.json';
import ru from './ru.json';

function keys(value: unknown, prefix = ''): string[] {
  if (typeof value !== 'object' || value === null) return [prefix];
  return Object.entries(value).flatMap(([key, child]) =>
    keys(child, prefix ? `${prefix}.${key}` : key),
  );
}

describe('translations', () => {
  it('have the same keys in English and Russian', () => {
    expect(keys(ru).sort()).toEqual(keys(en).sort());
  });

  it('have no empty strings', () => {
    const empty = [en, ru].flatMap((file) =>
      keys(file).filter(
        (path) =>
          path
            .split('.')
            .reduce<unknown>((node, key) => (node as Record<string, unknown>)[key], file) === '',
      ),
    );
    expect(empty).toEqual([]);
  });
});
