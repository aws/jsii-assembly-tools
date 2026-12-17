import { execFileSync } from 'node:child_process';
import * as semver from 'semver';

/**
 * Computes the next version for every package in the repository.
 *
 * All packages are released together with the same version. Projen calls this
 * once per package, so the result must not depend on the package: the version
 * is the highest released version of any package, bumped according to the
 * conventional commits in the whole repository since the latest release.
 *
 * Pass `atLeast:<version>` to release at least that version.
 */
function main() {
  const minVersion = parseArgs(process.argv.slice(2));

  const releases = git('tag', '--list', '*@v*')
    .split('\n')
    .map((tag) => ({ tag, version: tag.slice(tag.lastIndexOf('@v') + 2) }))
    .filter((release) => semver.valid(release.version))
    .sort((a, b) => semver.rcompare(a.version, b.version));

  const latest = releases[0];
  if (!latest) {
    throw new Error('No release tags found');
  }

  const messages = git(
    'log',
    '--no-merges',
    '--format=%B%x00',
    `${latest.tag}..HEAD`,
  )
    .split('\0')
    .map((m) => m.trim())
    .filter(Boolean);

  const next = semver.inc(latest.version, bumpType(messages))!;

  // eslint-disable-next-line no-console
  console.log(minVersion && semver.gt(minVersion, next) ? minVersion : next);
}

function parseArgs(args: string[]): string | undefined {
  let minVersion: string | undefined;
  for (const arg of args) {
    const [cmd, value] = arg.split(':');
    if (cmd !== 'atLeast' || !semver.valid(value)) {
      throw new Error(`Unknown argument: ${arg}`);
    }
    minVersion = value;
  }
  return minVersion;
}

function bumpType(messages: string[]): semver.ReleaseType {
  if (
    messages.some(
      (m) => /^\w+(\([^)]*\))?!:/.test(m) || /^BREAKING[ -]CHANGE:/m.test(m),
    )
  ) {
    return 'major';
  }
  if (messages.some((m) => /^feat(\([^)]*\))?:/.test(m))) {
    return 'minor';
  }
  return 'patch';
}

function git(...args: string[]): string {
  return execFileSync('git', args, { encoding: 'utf-8' }).trim();
}

main();
