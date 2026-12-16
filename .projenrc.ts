import * as path from 'node:path';
import { yarn } from 'cdklabs-projen-project-types';
import * as pj from 'projen';

const TYPESCRIPT_VERSION = '6.x';

/**
 * Projen's compiler options with newer TypeScript options it doesn't know about yet
 */
type CompilerOptions = pj.javascript.TypeScriptCompilerOptions & {
  readonly useDefineForClassFields?: boolean;
  readonly rewriteRelativeImportExtensions?: boolean;
};

const TS_COMPILER_OPTIONS: CompilerOptions = {
  target: 'ES2020',
  module: 'node16',
  moduleResolution: pj.javascript.TypeScriptModuleResolution.NODE16,
  lib: ['es2020', 'es2021.WeakRef'],
  declaration: true,
  declarationMap: true,
  sourceMap: true,
  inlineSourceMap: false,
  inlineSources: false,
  esModuleInterop: true,
  resolveJsonModule: true,
  skipLibCheck: true,
  stripInternal: false,
  useDefineForClassFields: false,
};

const repo = new yarn.CdkLabsMonorepo({
  name: 'jsii-assembly-tools',
  description:
    'Libraries and tools that read, validate and compare jsii assemblies',
  repository: 'https://github.com/aws/jsii-assembly-tools',
  defaultReleaseBranch: 'main',
  runner: pj.typescript.TypeScriptRunner.tsx(),
  typescriptVersion: TYPESCRIPT_VERSION,
  devDeps: [
    'cdklabs-projen-project-types',
    'semver',
    '@types/semver',
    'tsx',
    'jest@^30',
    '@types/jest',
    'ts-jest',
    'eslint@^9',
  ],

  nx: true,
  buildWithNx: true,
  yarnBerry: true,
  yarnBerryOptions: {
    version: '4.13.0',
  },
  consistentVersions: [
    'typescript',
    'jest',
    '@types/jest',
    'ts-jest',
    'eslint',
    'prettier',
    'projen',
  ],

  prettier: true,
  prettierOptions: {
    settings: {
      bracketSpacing: true,
      semi: true,
      singleQuote: true,
      tabWidth: 2,
      trailingComma: pj.javascript.TrailingComma.ALL,
    },
  },

  release: true,
  releaseOptions: {
    publishToNpm: true,
    majorVersion: 1,
    releaseTrigger: pj.release.ReleaseTrigger.workflowDispatch(),
  },
  npmTrustedPublishing: true,

  depsUpgradeOptions: {
    workflowOptions: {
      schedule: pj.javascript.UpgradeDependenciesSchedule.WEEKLY,
    },
  },

  githubOptions: {
    pullRequestLintOptions: {
      contributorStatement:
        'By submitting this pull request, I confirm that my contribution is made under the terms of the Apache-2.0 license',
      contributorStatementOptions: {
        exemptUsers: ['aws-cdk-automation', 'dependabot[bot]'],
      },
    },
  },
  autoApproveOptions: {
    allowedUsernames: ['aws-cdk-automation', 'dependabot[bot]'],
    secret: 'GITHUB_TOKEN',
  },
  // The contributor statement is appended by the pull request lint settings
  pullRequestTemplateContents: [''],
});

/**
 * Shared options for all workspaces.
 *
 * All published packages are released together with the same version:
 * every feature or fix anywhere in the repository releases all packages,
 * and `projenrc/next-version.ts` computes one version for all of them.
 */
function workspaceProps(name: string, workspaceScope = 'packages') {
  const repoRoot = path.posix.relative(`${workspaceScope}/${name}`, '.');
  return {
    parent: repo,
    name,
    workspaceScope,
    authorName: 'Amazon Web Services',
    authorUrl: 'https://aws.amazon.com',
    authorOrganization: true,
    typescriptVersion: TYPESCRIPT_VERSION,
    tsconfig: {
      compilerOptions: { ...TS_COMPILER_OPTIONS },
    },
    jestOptions: {
      jestVersion: '^30',
    },
    releasableCommits: pj.ReleasableCommits.featuresAndFixes(repoRoot),
    nextVersionCommand: `tsx ${repoRoot}/projenrc/next-version.ts`,
  } satisfies Partial<yarn.TypeScriptWorkspaceOptions>;
}

//////////////////////////////////////////////////////////////////////
// Packages

const spec = new yarn.TypeScriptWorkspace({
  ...workspaceProps('@jsii/spec'),
  description: 'Specification for jsii assemblies',
  devDeps: ['ajv@^8.20.0', 'esbuild@^0.28.2', 'typescript-json-schema@^0.68.0'],
  jestOptions: {
    ...workspaceProps('@jsii/spec').jestOptions,
    jestConfig: {
      coveragePathIgnorePatterns: ['/node_modules/', 'lib/validators.js'],
    },
  },
});
spec.compileTask.exec('bash build-tools/generate-json-schema.sh');
spec.gitignore.addPatterns('/schema/');

const checkNode = new yarn.TypeScriptWorkspace({
  ...workspaceProps('@jsii/check-node'),
  description: 'Checks for supported node versions',
  deps: ['chalk@^4.1.2', 'semver@^7.8.6'],
  devDeps: ['@types/semver@^7.8.0'],
  tsconfig: {
    compilerOptions: {
      ...TS_COMPILER_OPTIONS,
      // Must run on old versions of node, so it can warn about them
      target: 'ES2018',
    },
  },
});
checkNode.package.addField('exports', {
  '.': './lib/index.js',
  './package.json': './package.json',
  './run': './lib/run.js',
});

const ooAsciiTree = new yarn.TypeScriptWorkspace({
  ...workspaceProps('oo-ascii-tree'),
  description: 'object-oriented ascii tree renderer',
});

//////////////////////////////////////////////////////////////////////
// Fixtures

/**
 * Private test fixtures, compiled with jsii.
 */
function fixtureProps(name: string) {
  const { jestOptions: _, ...props } = workspaceProps(name, 'fixtures');
  return {
    ...props,
    private: true,
    homepage: 'https://github.com/aws/jsii',
    srcdir: 'lib',
    libdir: 'lib',
    eslint: false,
    prettier: false,
    jest: false,
    disableTsconfig: true,
    devDeps: ['jsii@6.0.1'],
  } satisfies Partial<yarn.TypeScriptWorkspaceOptions>;
}

function addFixtureIgnores(fixture: yarn.TypeScriptWorkspace) {
  fixture.gitignore.addPatterns(
    '*.js',
    '*.d.ts',
    '*.tsbuildinfo',
    'tsconfig.json',
    '.jsii',
    'build/',
    'dist/',
  );
}

const calcBundled = new yarn.TypeScriptWorkspace({
  ...fixtureProps('@fixtures/jsii-calc-bundled'),
  entrypoint: 'index.js',
  devDeps: [],
});
calcBundled.compileTask.reset();
calcBundled.gitignore.addPatterns('!/index.js');

const calcBaseOfBase = new yarn.TypeScriptWorkspace({
  ...fixtureProps('@scope/jsii-calc-base-of-base'),
  description: 'An example transitive dependency for jsii-calc.',
  entrypoint: 'build/lib/index.js',
  entrypointTypes: 'build/lib/index.d.ts',
});
calcBaseOfBase.compileTask.reset('jsii --project-references');
addFixtureIgnores(calcBaseOfBase);
calcBaseOfBase.package.addField('jsii', {
  outdir: 'dist',
  targets: {
    go: { moduleName: 'github.com/aws/jsii/jsii-calc/go' },
    java: {
      package: 'software.amazon.jsii.tests.calculator.baseofbase',
      maven: {
        groupId: 'software.amazon.jsii.tests',
        artifactId: 'calculator-base-of-base',
      },
    },
    dotnet: {
      namespace: 'Amazon.JSII.Tests.CalculatorNamespace.BaseOfBaseNamespace',
      packageId: 'Amazon.JSII.Tests.CalculatorPackageId.BaseOfBasePackageId',
    },
    python: {
      distName: 'scope.jsii-calc-base-of-base',
      module: 'scope.jsii_calc_base_of_base',
    },
  },
  tsc: { outDir: './build', rootDir: '.', types: [] },
  versionFormat: 'short',
  metadata: { jsii: { rosetta: { strict: true } } },
});

const calcBase = new yarn.TypeScriptWorkspace({
  ...fixtureProps('@scope/jsii-calc-base'),
  description: 'An example direct dependency for jsii-calc.',
  deps: [calcBaseOfBase],
  peerDeps: [calcBaseOfBase],
});
calcBase.compileTask.reset('jsii --project-references');
addFixtureIgnores(calcBase);
calcBase.package.addField('jsii', {
  metadata: {
    jsii: {
      pacmak: { hasDefaultInterfaces: false },
      rosetta: { strict: true },
    },
  },
  outdir: 'dist',
  targets: {
    go: { moduleName: 'github.com/aws/jsii/jsii-calc/go', packageName: 'jcb' },
    java: {
      package: 'software.amazon.jsii.tests.calculator.base',
      maven: {
        groupId: 'software.amazon.jsii.tests',
        artifactId: 'calculator-base',
      },
    },
    dotnet: {
      namespace: 'Amazon.JSII.Tests.CalculatorNamespace.BaseNamespace',
      packageId: 'Amazon.JSII.Tests.CalculatorPackageId.BasePackageId',
      iconUrl:
        'https://raw.githubusercontent.com/aws/aws-cdk/main/logo/default-256-dark.png',
    },
    python: {
      distName: 'scope.jsii-calc-base',
      module: 'scope.jsii_calc_base',
    },
  },
  tsc: { types: [] },
  versionFormat: 'short',
});

const calcLib = new yarn.TypeScriptWorkspace({
  ...fixtureProps('@scope/jsii-calc-lib'),
  description: 'A simple calcuator library built on JSII.',
  stability: 'deprecated',
  entrypoint: 'build/index.js',
  entrypointTypes: 'build/index.d.ts',
  deps: [calcBase],
  peerDeps: [calcBase, calcBaseOfBase],
});
calcLib.compileTask.reset(
  'jsii --project-references --strip-deprecated=deprecated-to-strip.txt',
);
addFixtureIgnores(calcLib);
calcLib.package.addField('deprecated', 'Really just deprecated for shows...');
calcLib.package.addField('jsii', {
  outdir: 'dist',
  targets: {
    go: {
      moduleName: 'github.com/aws/jsii/jsii-calc/go',
      versionSuffix: '-devpreview',
    },
    java: {
      package: 'software.amazon.jsii.tests.calculator.lib',
      maven: {
        groupId: 'software.amazon.jsii.tests',
        artifactId: 'calculator-lib',
        versionSuffix: '.DEVPREVIEW',
      },
    },
    dotnet: {
      namespace: 'Amazon.JSII.Tests.CalculatorNamespace.LibNamespace',
      packageId: 'Amazon.JSII.Tests.CalculatorPackageId.LibPackageId',
      versionSuffix: '-devpreview',
    },
    python: { distName: 'scope.jsii-calc-lib', module: 'scope.jsii_calc_lib' },
  },
  tsc: { outDir: 'build', sourceMap: false, types: [] },
  versionFormat: 'short',
  metadata: { jsii: { rosetta: { strict: true } } },
});

const calc = new yarn.TypeScriptWorkspace({
  ...fixtureProps('jsii-calc'),
  description: 'A simple calcuator built on JSII.',
  stability: 'stable',
  keywords: ['aws', 'jsii', 'test'],
  bin: { calc: 'bin/run' },
  deps: [calcBase, calcLib],
  peerDeps: [calcBase, calcLib],
  bundledDeps: [calcBundled.name],
});
calc.compileTask.reset(
  'jsii --project-references --silence-warnings reserved-word',
);
addFixtureIgnores(calc);
calc.package.addField('jsii', {
  outdir: 'dist',
  targets: {
    go: { moduleName: 'github.com/aws/jsii/jsii-calc/go' },
    java: {
      package: 'software.amazon.jsii.tests.calculator',
      maven: {
        groupId: 'software.amazon.jsii.tests',
        artifactId: 'calculator',
      },
    },
    dotnet: {
      namespace: 'Amazon.JSII.Tests.CalculatorNamespace',
      packageId: 'Amazon.JSII.Tests.CalculatorPackageId',
      iconUrl:
        'https://sdk-for-net.amazonwebservices.com/images/AWSLogo128x128.png',
    },
    python: {
      distName: 'jsii-calc',
      module: 'jsii_calc',
      classifiers: ['Test :: Classifier :: Is Dummy'],
    },
  },
  tsc: { types: ['node'] },
  metadata: {
    'jsii:boolean': true,
    'jsii:number': 1337,
    'jsii:object': { string: 'yes!' },
    jsii: { rosetta: { strict: true } },
  },
  versionFormat: 'short',
});

//////////////////////////////////////////////////////////////////////
// Packages that depend on other packages

const reflect = new yarn.TypeScriptWorkspace({
  ...workspaceProps('jsii-reflect'),
  description: 'strongly-typed reflection library and tools for jsii',
  deps: [
    spec.customizeReference({ versionType: 'exact' }),
    checkNode.customizeReference({ versionType: 'exact' }),
    ooAsciiTree,
    'chalk@^4',
    'fs-extra@^10.1.0',
    'yargs@^17.7.3',
  ],
  // The fixtures are referenced by name, so their jsii-generated tsconfig is not a project reference
  devDeps: [
    '@types/fs-extra@^9.0.13',
    '@types/yargs@^17.0.33',
    'jsii@^6.0.1',
    `${calc.name}@^0.0.0`,
    `${calcLib.name}@^0.0.0`,
  ],
  excludeDepsFromUpgrade: [calc.name, calcLib.name],
  tsconfig: {
    compilerOptions: {
      ...TS_COMPILER_OPTIONS,
      experimentalDecorators: true,
    },
  },
  jestOptions: {
    ...workspaceProps('jsii-reflect').jestOptions,
    jestConfig: {
      coverageThreshold: { branches: 39, statements: 54 },
    },
  },
});

const diff = new yarn.TypeScriptWorkspace({
  ...workspaceProps('jsii-diff'),
  description: 'Assembly comparison for jsii',
  deps: [
    spec.customizeReference({ versionType: 'exact' }),
    checkNode.customizeReference({ versionType: 'exact' }),
    reflect,
    'fs-extra@^10.1.0',
    'log4js@^6.9.1',
    'yargs@^17.7.3',
  ],
  devDeps: [
    '@types/fs-extra@^9.0.13',
    '@types/tar-fs@^2.0.4',
    '@types/yargs@^17.0.33',
    'jsii@^6.0.1',
    'jest-expect-message@^1.1.3',
  ],
});
diff.compileTask.prependExec('bash build-tools/generate-version.sh');
diff.gitignore.addPatterns('/src/version.ts');

const ESM_COMPILER_OPTIONS: CompilerOptions = {
  ...TS_COMPILER_OPTIONS,
  rewriteRelativeImportExtensions: true,
};

const config = new yarn.TypeScriptWorkspace({
  ...workspaceProps('jsii-config'),
  description:
    'CLI tool for configuring jsii module configuration in package.json',
  deps: [
    '@inquirer/prompts@^8.8.2',
    spec.customizeReference({ versionType: 'exact' }),
    checkNode.customizeReference({ versionType: 'exact' }),
    'yargs@^17.7.3',
  ],
  devDeps: [
    '@jest/globals@^30.5.2',
    '@types/yargs@^17.0.33',
    'jest-expect-message@^1.1.3',
  ],
  tsconfig: {
    compilerOptions: ESM_COMPILER_OPTIONS,
  },
  jestOptions: {
    ...workspaceProps('jsii-config').jestOptions,
    jestConfig: {
      extensionsToTreatAsEsm: ['.ts'],
      // ts-jest rewrites relative `.ts` imports to `.js`, map them back to the sources
      moduleNameMapper: { '^(\\.{1,2}/.*)\\.js$': '$1' },
    },
  },
});
// jsii-config is an ESM package
config.package.addField('type', 'module');
if (config.jest) {
  config.jest.config.transform = {
    '^.+\\.tsx?$': [
      'ts-jest',
      { tsconfig: config.tsconfigDev.fileName, useESM: true },
    ],
  };
}
config.testTask.env('NODE_OPTIONS', '--experimental-vm-modules');
// The generated .eslintrc.js is CommonJS and cannot load in an ESM package.
// ESLint falls back to .eslintrc.json, which works when run from the package directory.
config.tryRemoveFile('.eslintrc.js');

// The root fmt task lints the projenrc files with the legacy .eslintrc.json config
repo.tasks.tryFind('fmt')?.env('ESLINT_USE_FLAT_CONFIG', 'false');

// The same Node types everywhere, matching the oldest supported Node version
[repo, ...repo.subprojects].forEach((p) => p.addDevDeps('@types/node@^22'));

const publishedPackages = [spec, checkNode, ooAsciiTree, reflect, diff, config];
for (const ws of publishedPackages) {
  // Development files that don't belong in the npm package
  ws.addPackageIgnore('.eslintrc.js');
  ws.addPackageIgnore('.yarnrc.yml');
  ws.addPackageIgnore('/build-tools/');
  ws.addPackageIgnore('/test-data/');
  ws.addPackageIgnore('*.gif');

  // Local additions to the projen eslint defaults, carried over from the previous setup
  ws.eslint?.addRules({
    '@typescript-eslint/no-shadow': 'off',
    '@typescript-eslint/member-ordering': [
      'error',
      {
        default: [
          'static-field',
          'static-method',
          'instance-field',
          'constructor',
          'instance-method',
        ],
      },
    ],
  });
}

repo.synth();
