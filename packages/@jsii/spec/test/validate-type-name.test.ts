import { validateTypeNames } from '../src/validate-type-name';

/**
 * An assembly whose names are all safe, including the things that look
 * dangerous but are not: a scoped package name (which contains a `/` and is the
 * first segment of every fqn), and dotted namespaces and fqns.
 */
const CLEAN_ASSEMBLY = {
  name: '@scope/pkg',
  types: {
    '@scope/pkg.Bucket': {
      assembly: '@scope/pkg',
      fqn: '@scope/pkg.Bucket',
      name: 'Bucket',
      kind: 'class',
    },
    '@scope/pkg.aws_s3.Bucket': {
      assembly: '@scope/pkg',
      fqn: '@scope/pkg.aws_s3.Bucket',
      namespace: 'aws_s3',
      name: 'Bucket',
      kind: 'class',
    },
  },
  submodules: {
    '@scope/pkg.aws_s3': {},
  },
  dependencyClosure: {
    '@scope/dep': {
      submodules: {
        '@scope/dep.sub': {},
      },
    },
  },
};

const UNSAFE_NAME = '../evil';

/** A deep copy of `CLEAN_ASSEMBLY` with `mutate` applied to it. */
function assemblyWith(mutate: (assembly: any) => void): any {
  const assembly = structuredClone(CLEAN_ASSEMBLY) as any;
  mutate(assembly);
  return assembly;
}

describe(validateTypeNames, () => {
  test('accepts an assembly whose names are all safe', () => {
    expect(() => validateTypeNames(CLEAN_ASSEMBLY)).not.toThrow();
  });

  describe('unsafe names', () => {
    test.each([
      ['parent directory', '..'],
      ['parent traversal', '../evil'],
      ['windows parent traversal', '..\\evil'],
      ['nested parent traversal', 'sub/../../evil'],
      ['embedded parent traversal', 'Foo..Bar'],
      ['trailing parent traversal', 'Foo..'],
      ['bare backslash', 'Foo\\Bar'],
      ['leading backslash', '\\Foo'],
    ])('rejects a type name containing a %s', (_, name) => {
      const assembly = assemblyWith((a) => {
        a.types['@scope/pkg.Bucket'].name = name;
      });

      expect(() => validateTypeNames(assembly)).toThrow(
        /cannot safely be used as file names/,
      );
    });

    test.each([
      ['a scoped package name', '@scope/pkg'],
      ['a scoped fqn', '@scope/pkg.Bucket'],
      ['a dotted fqn', 'pkg.aws_s3.Bucket'],
      ['a bare forward slash', 'foo/bar'],
      ['a simple name', 'Bucket'],
      ['a single dot', 'foo.bar'],
    ])('accepts %s', (_, name) => {
      const assembly = assemblyWith((a) => {
        a.types['@scope/pkg.Bucket'].name = name;
      });

      expect(() => validateTypeNames(assembly)).not.toThrow();
    });
  });

  describe('checks every place a name can hide', () => {
    test.each([
      [
        'a types key',
        (a: any) => {
          a.types[UNSAFE_NAME] = a.types['@scope/pkg.Bucket'];
        },
      ],
      [
        'a type fqn',
        (a: any) => (a.types['@scope/pkg.Bucket'].fqn = UNSAFE_NAME),
      ],
      [
        'a type namespace',
        (a: any) => (a.types['@scope/pkg.Bucket'].namespace = UNSAFE_NAME),
      ],
      [
        'a type name',
        (a: any) => (a.types['@scope/pkg.Bucket'].name = UNSAFE_NAME),
      ],
      ['a submodules key', (a: any) => (a.submodules[UNSAFE_NAME] = {})],
      [
        'a dependencyClosure key',
        (a: any) => (a.dependencyClosure[UNSAFE_NAME] = {}),
      ],
      [
        'a dependencyClosure submodules key',
        (a: any) =>
          (a.dependencyClosure['@scope/dep'].submodules[UNSAFE_NAME] = {}),
      ],
    ])('rejects an unsafe name in %s', (_, mutate) => {
      expect(() => validateTypeNames(assemblyWith(mutate as any))).toThrow(
        /cannot safely be used as file names/,
      );
    });
  });

  describe('tolerates unvalidated input', () => {
    // Shape problems are the schema validator's business; this function must
    // not turn them into a `TypeError` on the `validate: false` path.
    test.each([null, undefined, 42, 'not an assembly', true, []])(
      'does not throw on %j',
      (assembly) => {
        expect(() => validateTypeNames(assembly)).not.toThrow();
      },
    );

    test.each([
      ['types is not an object', { types: 'nope' }],
      ['types is null', { types: null }],
      ['types is an array', { types: ['..'] }],
      ['a type is null', { types: { 'pkg.Bucket': null } }],
      ['a type is not an object', { types: { 'pkg.Bucket': 'nope' } }],
      ['a name is not a string', { types: { 'pkg.Bucket': { fqn: 42 } } }],
      ['submodules is not an object', { submodules: 'nope' }],
      ['dependencyClosure is not an object', { dependencyClosure: 42 }],
      [
        'a dependencyClosure entry is not an object',
        { dependencyClosure: { dep: 'nope' } },
      ],
    ])('does not throw when %s', (_, assembly) => {
      expect(() => validateTypeNames(assembly)).not.toThrow();
    });
  });

  describe('error message', () => {
    test('quotes the offending name', () => {
      const assembly = assemblyWith((a) => {
        a.types['@scope/pkg.Bucket'].name = UNSAFE_NAME;
      });

      expect(() => validateTypeNames(assembly)).toThrow(/"\.\.\/evil"/);
    });

    test('reports the total count but quotes at most 5 names', () => {
      const assembly = assemblyWith((a) => {
        a.types = Object.fromEntries(
          Array.from({ length: 8 }, (_, i) => [
            `@scope/pkg.T${i}`,
            {
              assembly: '@scope/pkg',
              fqn: `@scope/pkg.T${i}`,
              name: `Bad${i}..x`,
              kind: 'class',
            },
          ]),
        );
      });

      expect(() => validateTypeNames(assembly)).toThrow(/8 name\(s\)/);
      expect(() => validateTypeNames(assembly)).toThrow(/and 3 more/);
      expect(() => validateTypeNames(assembly)).toThrow(/"Bad4\.\.x"/);
      expect(() => validateTypeNames(assembly)).not.toThrow(/"Bad5\.\.x"/);
    });
  });
});
