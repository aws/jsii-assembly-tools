# jsii-assembly-tools

This repository contains the libraries and tools that read, validate and compare _jsii assemblies_.
An assembly is the `.jsii` file the [jsii compiler][jsii-compiler] writes next to a compiled TypeScript library.
It describes the library's public API in a language-independent way.

The packages in this repository used to live in [aws/jsii][jsii].
We moved them here with their full commit history.

## Packages

| Package | Description |
| --- | --- |
| [`@jsii/spec`](packages/@jsii/spec) | The schema of the `.jsii` assembly format, with TypeScript types and validation. |
| [`@jsii/check-node`](packages/@jsii/check-node) | Checks whether the running Node.js version is supported by the jsii toolchain. |
| [`jsii-reflect`](packages/jsii-reflect) | A strongly-typed reflection library for assemblies, and the `jsii-tree` and `jsii-query` CLIs. |
| [`jsii-diff`](packages/jsii-diff) | Compares two versions of an assembly and reports breaking API changes. |
| [`jsii-config`](packages/jsii-config) | An interactive CLI to set up the `jsii` section of a `package.json`. |
| [`oo-ascii-tree`](packages/oo-ascii-tree) | An object-oriented ASCII tree renderer, used by `jsii-tree`. |

## Related repositories

The rest of the jsii toolchain lives in these repositories:

- [aws/jsii-compiler][jsii-compiler] has the `jsii` compiler.
- [aws/jsii-rosetta][jsii-rosetta] has `jsii-rosetta`, which translates code samples into other languages.
- [aws/jsii][jsii] has `jsii-pacmak`, the JavaScript kernel and the runtime libraries for every target language.

The documentation for jsii is at <https://aws.github.io/jsii>.

## Development

This repository is a Yarn 4 workspace managed by [projen](https://projen.io), and Nx runs the build.
The project configuration lives in `.projenrc.ts`.
Don't edit generated files such as `package.json` or `tsconfig.json` by hand; change `.projenrc.ts` and run `yarn projen` instead.

Enable Corepack so the right Yarn version is used:

```console
corepack enable
yarn install
yarn build
```

You can also build and test a single package from its directory, for example `cd packages/jsii-reflect && yarn test`.
The tests update snapshots when you run them locally, so review snapshot changes before you commit them.

All packages are released together and always have the same version.

The test fixtures `jsii-calc`, `@scope/*` and `@fixtures/jsii-calc-bundled` in `fixtures/` are copies of the fixtures in aws/jsii.
Only the `jsii-reflect` tests use them.
We plan to replace them with smaller fixtures that only contain what the tests need.

## Contributing

See [CONTRIBUTING](CONTRIBUTING.md).

## Security

See [CONTRIBUTING](CONTRIBUTING.md#security-issue-notifications) for more information.

## License

This project is licensed under the Apache-2.0 License.

[jsii]: https://github.com/aws/jsii
[jsii-compiler]: https://github.com/aws/jsii-compiler
[jsii-rosetta]: https://github.com/aws/jsii-rosetta
