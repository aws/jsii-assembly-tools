import * as path from 'node:path';
import { yarn } from 'cdklabs-projen-project-types';
import * as pj from 'projen';

const TYPESCRIPT_VERSION = '6.x';

/**
 * The lowest version the next release of all packages can have.
 * Releases continue from the higher of this and the latest release.
 */
const MIN_VERSION = '1.500.0';

/**
 * Options that differ from the projen defaults
 */
const TS_COMPILER_OPTIONS: pj.javascript.TypeScriptCompilerOptions = {
  module: 'node16',
  moduleResolution: pj.javascript.TypeScriptModuleResolution.NODE16,
  // @jsii/check-node uses WeakRef
  lib: ['es2020', 'es2021.WeakRef'],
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
    // For the fmt task, which lints the projenrc files with the root .eslintrc.json
    'eslint@^9',
    '@typescript-eslint/eslint-plugin@^8',
    '@typescript-eslint/parser@^8',
  ],

  nx: true,
  buildWithNx: true,
  yarnBerry: true,
  yarnBerryOptions: {
    version: '4.13.0',
  },
  consistentVersions: ['typescript', 'projen'],

  prettier: true,
  prettierOptions: {
    settings: {
      singleQuote: true,
    },
  },

  release: true,
  releaseOptions: {
    majorVersion: 1,
    // Every Wednesday at 10:00 UTC. Can also be started by hand.
    releaseTrigger: pj.release.ReleaseTrigger.scheduled({
      schedule: '0 10 * * 3',
    }),
  },
  npmTrustedPublishing: true,
  // The publish jobs run in this GitHub environment, which npm trusted publishing is bound to
  releaseEnvironment: 'release',

  depsUpgradeOptions: {
    workflowOptions: {
      schedule: pj.javascript.UpgradeDependenciesSchedule.WEEKLY,
    },
  },

  githubOptions: {
    projenCredentials: pj.github.GithubCredentials.fromPersonalAccessToken({
      secret: 'PROJEN_GITHUB_TOKEN',
      environment: 'automation',
    }),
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
function workspaceProps(name: string) {
  const repoRoot = path.posix.relative(`packages/${name}`, '.');
  return {
    parent: repo,
    name,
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
    nextVersionCommand: `tsx ${repoRoot}/projenrc/next-version.ts atLeast:${MIN_VERSION}`,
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
  devDeps: ['@types/fs-extra@^9.0.13', '@types/yargs@^17.0.33', 'jsii@^6.0.1'],
  jestOptions: {
    ...workspaceProps('jsii-reflect').jestOptions,
    jestConfig: {
      // Compiles the test fixtures once per test run
      globalSetup: '<rootDir>/test/global-setup.ts',
      globalTeardown: '<rootDir>/test/global-teardown.ts',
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
  ],
});
diff.compileTask.prependExec('bash build-tools/generate-version.sh');
diff.gitignore.addPatterns('/src/version.ts');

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
  devDeps: ['@jest/globals@^30.5.2', '@types/yargs@^17.0.33'],
  tsconfig: {
    compilerOptions: {
      ...TS_COMPILER_OPTIONS,
      // Projen's compiler options don't know this TypeScript 5.7 option yet
      ...({ rewriteRelativeImportExtensions: true } as object),
    },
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
// https://github.com/cdklabs/cdklabs-projen-project-types/issues/1008
config.tryRemoveFile('.eslintrc.js');

// The root fmt task lints the projenrc files with the legacy .eslintrc.json config
// https://github.com/cdklabs/cdklabs-projen-project-types/issues/1006
repo.tasks.tryFind('fmt')?.env('ESLINT_USE_FLAT_CONFIG', 'false');

// CdkLabsMonorepo creates the auto-queue workflow with its own credentials, which ignore projenCredentials.
// Run it in the same environment, so PROJEN_GITHUB_TOKEN only needs to exist there.
// https://github.com/cdklabs/cdklabs-projen-project-types/issues/1009
repo.github
  ?.tryFindWorkflow('auto-queue')
  ?.file?.addOverride('jobs.enableAutoQueue.environment', 'automation');

// CodeQL code scanning, also on merge queue entries.
// GitHub's default setup does not run on merge_group events, so the required Analyze checks never report there.
const codeqlAction = (name: string) =>
  `github/codeql-action/${name}@536ab0cf61cdc964bbc218ac93b5274e7c297b2c`; // v4.39.7
const codeql = new pj.github.GithubWorkflow(repo.github!, 'codeql');
codeql.on({
  pullRequest: {},
  mergeGroup: {},
  push: { branches: ['main'] },
  schedule: [{ cron: '0 6 * * 1' }],
  workflowDispatch: {},
});
codeql.addJobs({
  analyze: {
    name: 'Analyze (${{ matrix.language }})',
    ...repo.github!.runsOnConfig(),
    permissions: {
      contents: pj.github.workflows.JobPermission.READ,
      securityEvents: pj.github.workflows.JobPermission.WRITE,
    },
    strategy: {
      failFast: false,
      matrix: { domain: { language: ['javascript-typescript', 'actions'] } },
    },
    steps: [
      pj.github.WorkflowSteps.checkout(),
      {
        name: 'Initialize CodeQL',
        uses: codeqlAction('init'),
        with: { languages: '${{ matrix.language }}', 'build-mode': 'none' },
      },
      {
        name: 'Perform CodeQL Analysis',
        uses: codeqlAction('analyze'),
        with: { category: '/language:${{ matrix.language }}' },
      },
    ],
  },
});

// The same Node types everywhere, matching the oldest supported Node version
[repo, ...repo.subprojects].forEach((p) => p.addDevDeps('@types/node@^22'));

const publishedPackages = [spec, checkNode, ooAsciiTree, reflect, diff, config];
for (const ws of publishedPackages) {
  // Generated files that cdklabs-projen-project-types does not exclude from the npm package
  // https://github.com/cdklabs/cdklabs-projen-project-types/issues/1007
  ws.addPackageIgnore('.eslintrc.js');
  ws.addPackageIgnore('.yarnrc.yml');
  ws.addPackageIgnore('/build-tools/');
  ws.addPackageIgnore('*.gif');
}

repo.synth();
