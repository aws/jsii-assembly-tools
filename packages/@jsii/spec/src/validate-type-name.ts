/**
 * The maximum number of offending names quoted in the error message.
 *
 * A broken or hostile assembly can declare thousands of bad names, and an error
 * listing all of them is unreadable. Report the total count, then quote at most
 * this many examples.
 */
const MAX_REPORTED_NAMES = 5;

/**
 * The shape of every name an assembly may use as a path segment.
 */
const SAFE_NAME = new RegExp(
  [
    '^',
    '(@[a-z0-9._-]+\\/)?', // NPM namespace
    '[a-z0-9_-]+', // identifier
    '(\\.[a-z0-9_-]+)*', // additional identifiers, separated by dots
    '$',
  ].join(''),
  'i',
);

/**
 * Validates that the names declared by an assembly cannot escape a directory
 * when used as path segments.
 *
 * @param assembly a parsed assembly, which may or may not have been validated
 *
 * @throws if any declared name could escape its containing directory
 */
export function validateTypeNames(assembly: any): void {
  if (typeof assembly !== 'object' || assembly === null) {
    return;
  }

  const problems = new Array<string>();

  for (const [key, type] of objectEntries(assembly.types)) {
    validateName(key, problems);

    if (typeof type === 'object' && type !== null) {
      const { fqn, namespace, name } = type as Record<string, unknown>;
      validateName(fqn, problems);
      validateName(namespace, problems);
      validateName(name, problems);
    }
  }

  // Submodule fqns become package/module directories in the generated code.
  for (const [key] of objectEntries(assembly.submodules)) {
    validateName(key, problems);
  }

  // The dependency closure is naming configuration *copied into* this assembly,
  // so a consumer may use these names without ever loading (and thus checking)
  // the dependency's own assembly file.
  for (const [key, config] of objectEntries(assembly.dependencyClosure)) {
    validateName(key, problems);

    if (typeof config === 'object' && config !== null) {
      for (const [subKey] of objectEntries(
        (config as Record<string, unknown>).submodules,
      )) {
        validateName(subKey, problems);
      }
    }
  }

  if (problems.length > 0) {
    const shown = problems.slice(0, MAX_REPORTED_NAMES);
    const hidden = problems.length - shown.length;
    throw new Error(
      `Invalid assembly: ${problems.length} name(s) cannot safely be used as file names, because they are not dotted identifiers (optionally prefixed with an npm scope): ${shown.join(
        '; ',
      )}${hidden > 0 ? `; and ${hidden} more` : ''}`,
    );
  }
}

/**
 * Checks that a name is safe to use as a path segment.
 *
 * @param name the name to check; anything that is not a string is skipped
 * @param problems collects the offending name, if there is one
 */
function validateName(name: unknown, problems: string[]): void {
  if (typeof name !== 'string') {
    return;
  }

  if (!SAFE_NAME.test(name)) {
    problems.push(`${JSON.stringify(name)}`);
  }
}

/**
 * The entries of `value` if it is a plain object, or nothing at all.
 *
 * Keeps the walk above free of repeated shape checks: on the `validate: false`
 * path any of these maps can be a string, an array, `null`, or missing.
 */
function objectEntries(value: unknown): Array<[string, unknown]> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return [];
  }
  return Object.entries(value);
}
