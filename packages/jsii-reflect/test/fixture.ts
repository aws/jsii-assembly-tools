import * as fs from 'node:fs';
import * as path from 'node:path';
import { compileJsiiForTest, TestWorkspace } from 'jsii';

/**
 * Environment variable that holds the directory of the compiled fixtures
 */
const FIXTURES_DIR_ENV = 'JSII_REFLECT_FIXTURES_DIR';

/**
 * The directory of a compiled fixture package.
 *
 * The fixtures are compiled once per test run, see `global-setup.ts`.
 */
export function fixtureDir(name: string): string {
  const workspace = process.env[FIXTURES_DIR_ENV];
  if (!workspace) {
    throw new Error(
      `${FIXTURES_DIR_ENV} is not set, the fixtures have not been built`,
    );
  }
  return path.join(workspace, 'node_modules', name);
}

/**
 * Compiles the fixture packages into a temporary workspace.
 *
 * `jsii-calc` depends on `@scope/jsii-calc-lib`, which depends on `@scope/jsii-calc-base`,
 * which depends on `@scope/jsii-calc-base-of-base`. `jsii-calc` also bundles a plain
 * JavaScript package. The packages are installed into the workspace's `node_modules`,
 * so they are loaded the same way as packages installed by a package manager.
 */
export function buildFixtures(): void {
  const workspace = TestWorkspace.create();
  process.env[FIXTURES_DIR_ENV] = workspace.rootDirectory;

  const baseOfBase = compile(
    workspace,
    '@scope/jsii-calc-base-of-base',
    BASE_OF_BASE,
    [],
    {
      // The entry point is in a subdirectory, so finding the package.json has to search upwards
      main: 'build/index.js',
      types: 'build/index.d.ts',
      jsii: { tsc: { outDir: 'build' } },
    },
  );
  const base = compile(workspace, '@scope/jsii-calc-base', BASE, [baseOfBase]);
  const lib = compile(
    workspace,
    '@scope/jsii-calc-lib',
    LIB,
    [base, baseOfBase],
    {
      stability: 'deprecated',
    },
  );

  installPlainPackage(
    workspace,
    '@fixtures/jsii-calc-bundled',
    'module.exports = { foo: 42 };',
  );
  compile(workspace, 'jsii-calc', CALC, [lib, base, baseOfBase], {
    homepage: 'https://github.com/aws/jsii',
    stability: 'stable',
    dependencies: {
      '@fixtures/jsii-calc-bundled': '0.0.0',
      '@scope/jsii-calc-base': '0.0.0',
      '@scope/jsii-calc-lib': '0.0.0',
    },
    peerDependencies: {
      '@scope/jsii-calc-base': '0.0.0',
      '@scope/jsii-calc-lib': '0.0.0',
    },
    bundledDependencies: ['@fixtures/jsii-calc-bundled'],
    jsii: {
      targets: {
        java: {
          package: 'software.amazon.jsii.tests.calculator',
          maven: {
            groupId: 'software.amazon.jsii.tests',
            artifactId: 'calculator',
          },
        },
        python: { distName: 'jsii-calc', module: 'jsii_calc' },
      },
      metadata: { 'jsii:boolean': true, 'jsii:number': 1337 },
    },
  });
}

export function cleanUpFixtures() {
  const workspace = process.env[FIXTURES_DIR_ENV];
  if (workspace) {
    fs.rmSync(workspace, { recursive: true, force: true });
  }
}

/**
 * Source files of a package, which must include `index.ts`
 */
type SourceFiles = { 'index.ts': string; [name: string]: string };

/**
 * Compiles a package and installs it into the workspace
 */
function compile(
  workspace: TestWorkspace,
  name: string,
  files: SourceFiles,
  dependencies: string[] = [],
  packageJson: Record<string, unknown> = {},
): string {
  const compilationDirectory = fs.mkdtempSync(
    path.join(workspace.rootDirectory, 'compile-'),
  );
  const deps = Object.fromEntries(dependencies.map((d) => [d, '0.0.0']));

  const result = compileJsiiForTest(files, {
    compilationDirectory,
    packageJson: {
      name,
      version: '0.0.0',
      ...(dependencies.length > 0
        ? { dependencies: deps, peerDependencies: deps }
        : {}),
      ...packageJson,
    },
  });
  workspace.addDependency(result);
  return name;
}

/**
 * Installs a package without a jsii assembly
 */
function installPlainPackage(
  workspace: TestWorkspace,
  name: string,
  indexJs: string,
) {
  const dir = path.join(workspace.rootDirectory, 'node_modules', name);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(
    path.join(dir, 'package.json'),
    JSON.stringify({ name, version: '0.0.0', main: 'index.js' }),
  );
  fs.writeFileSync(path.join(dir, 'index.js'), indexJs);
}

const BASE_OF_BASE = {
  'index.ts': `
    export interface IVeryBaseInterface {
      foo(): void;
    }

    export interface VeryBaseProps {
      readonly foo: Very;
    }

    /**
     * Something here
     * @experimental
     */
    export class Very {
      public hey() {
        return 42;
      }
    }

    export class StaticConsumer {
      public static consume(..._args: any[]): void {
        return;
      }

      private constructor() {}
    }
  `,
};

const BASE = {
  'index.ts': `
    import { IVeryBaseInterface, VeryBaseProps } from '@scope/jsii-calc-base-of-base';

    /**
     * A base class.
     */
    export abstract class Base {
      /**
       * @returns the name of the class
       */
      public typeName() {
        return (this.constructor as any).name;
      }
    }

    export interface BaseProps extends VeryBaseProps {
      readonly bar: string;
    }

    export interface IBaseInterface extends IVeryBaseInterface {
      bar(): void;
    }
  `,
};

const LIB = {
  'index.ts': `
    import * as base from '@scope/jsii-calc-base';

    /**
     * Abstract class which represents a numeric value.
     */
    export abstract class NumericValue extends base.Base {
      /**
       * The value.
       */
      public abstract readonly value: number;

      /**
       * String representation of the value.
       */
      public toString() {
        return this.value.toString();
      }
    }

    /**
     * The general contract for a concrete number.
     */
    export interface IDoublable {
      readonly doubleValue: number;
    }

    /**
     * Represents a concrete number.
     */
    export class Number extends NumericValue implements IDoublable {
      /**
       * Creates a Number object.
       * @param value The number.
       */
      public constructor(public readonly value: number) {
        super();
      }

      /**
       * The number multiplied by 2.
       */
      public get doubleValue() {
        return 2 * this.value;
      }
    }

    /**
     * Represents an operation on values.
     */
    export abstract class Operation extends NumericValue {
      public abstract toString(): string;
    }

    /**
     * Interface that inherits from packages 2 levels up the tree
     */
    export interface IThreeLevelsInterface extends base.IBaseInterface {
      baz(): void;
    }

    /**
     * Check that enums from \\@scoped packages can be references.
     */
    export enum EnumFromScopedModule {
      VALUE1,
      VALUE2,
    }
  `,
};

const CALC = {
  'index.ts': `
    export * from './calculator';
    export * from './compliance';
    export * from './documented';
    export * as submodule from './submodule';
  `,

  'calculator.ts': `
    import { Number, NumericValue, Operation } from '@scope/jsii-calc-lib';

    /**
     * Properties for Calculator.
     */
    export interface CalculatorProps {
      /**
       * The initial value of the calculator.
       *
       * @default 0
       */
      readonly initialValue?: number;

      /**
       * The maximum value the calculator can store.
       *
       * @default none
       */
      readonly maximumValue?: number;
    }

    export namespace composition {
      /**
       * Abstract operation composed from an expression of other operations.
       */
      export abstract class CompositeOperation extends Operation {
        /**
         * A set of postfixes to include in a decorated .toString().
         */
        public decorationPostfixes = new Array<string>();

        /**
         * The expression that this operation consists of.
         */
        public abstract readonly expression: NumericValue;

        /**
         * The value.
         */
        public get value() {
          return this.expression.value;
        }

        /**
         * String representation of the value.
         */
        public toString() {
          return this.expression.toString();
        }
      }
    }

    /**
     * A calculator which maintains a current value and allows adding operations.
     */
    export class Calculator extends composition.CompositeOperation {
      /**
       * The current value.
       */
      public curr: NumericValue;

      /**
       * The maximum value allows in this calculator.
       */
      public maxValue?: number;

      /**
       * A map of per operation name of all operations performed.
       */
      public readonly operationsMap: { [op: string]: NumericValue[] } = {};

      /**
       * Example of a property that accepts a union of types.
       */
      public unionProperty?: Number | Calculator;

      /**
       * Creates a Calculator object.
       * @param props Initialization properties.
       */
      public constructor(props?: CalculatorProps) {
        super();
        this.curr = new Number(props?.initialValue ?? 0);
        this.maxValue = props?.maximumValue;
      }

      /**
       * Returns the expression.
       */
      public get expression() {
        return this.curr;
      }

      /**
       * Adds a number to the current value.
       */
      public add(value: number) {
        this.curr = new Number(this.curr.value + value);
      }

      /**
       * Negates the current value.
       */
      public neg() {
        this.curr = new Number(-this.curr.value);
      }
    }
  `,

  'compliance.ts': `
    import * as base from '@scope/jsii-calc-base';
    import { Number as LibNumber, NumericValue } from '@scope/jsii-calc-lib';

    export enum AllTypesEnum {
      MY_ENUM_VALUE,
      YOUR_ENUM_VALUE = 100,
      THIS_IS_GREAT,
    }

    export enum StringEnum {
      A = 'A!',
      B = 'B?',
    }

    /**
     * This class includes property for all types supported by jsii.
     */
    export class AllTypes {
      public booleanProperty = true;
      public stringProperty = 'hello';
      public numberProperty = 1234;
      public dateProperty = new Date();
      public jsonProperty: { [key: string]: any } = {};
      public mapProperty: { [key: string]: LibNumber } = {};
      public arrayProperty: string[] = [];
      public anyProperty: any;
      public anyArrayProperty: any[] = [];
      public anyMapProperty: { [key: string]: any } = {};
      public unknownProperty: unknown;
      public unionProperty: string | number | LibNumber = 'foo';
      public unionArrayProperty: Array<NumericValue | number> = [];
      public unionMapProperty: { [key: string]: LibNumber | number | string } = {};
      public arrayOfMapsProperty: Array<{ [key: string]: number }> = [];
      public mapOfArraysProperty: { [key: string]: string[] } = {};
      public unionOfCollectionsProperty: string[] | { [key: string]: number } = [];
      public optionalEnumValue?: StringEnum;
      public enumProperty = AllTypesEnum.THIS_IS_GREAT;

      public enumMethod(value: StringEnum) {
        return value;
      }

      public anyOut(): any {
        return new LibNumber(42);
      }

      public anyIn(_inp: any) {
        return;
      }
    }

    export interface IPublicInterface {
      bye(): string;
    }

    export interface IInterfaceWithMethods {
      readonly value: string;

      doThings(): void;

      connect(): void;
    }

    /**
     * Even though this interface has only properties, it is disqualified from being a datatype
     * because it inherits from an interface that is not a datatype.
     */
    export interface IInterfaceThatShouldNotBeADataType extends IInterfaceWithMethods {
      readonly otherValue: string;
    }

    export interface ImplictBaseOfBase extends base.BaseProps {
      readonly goo: Date;
    }

    export interface IInterfaceImplementedByAbstractClass {
      readonly propFromInterface: string;
    }

    export abstract class AbstractClassBase {
      public abstract readonly abstractProperty: string;
    }

    export abstract class AbstractClass extends AbstractClassBase implements IInterfaceImplementedByAbstractClass {
      public abstract abstractMethod(name: string): string;

      public nonAbstractMethod() {
        return 42;
      }

      public configure(): void {
        return;
      }

      public get propFromInterface() {
        return 'propFromInterfaceValue';
      }
    }

    export class ExportedBaseClass {
      public constructor(public readonly success: boolean) {}
    }

    /**
     * A class with async methods and protected members.
     */
    export class AsyncVirtualMethods {
      public static readonly DEFAULT_VALUE = 42;

      protected readonly protectedValue = 1;

      public async callMe(): Promise<number> {
        return this.overrideMe(10);
      }

      public async overrideMe(mult: number): Promise<number> {
        return mult * 2;
      }

      protected protectedMethod(_optional?: string): void {
        return;
      }
    }

    export interface IFoo {
      readonly foo: string;
    }

    export interface IBar {
      readonly bar: string;
    }

    /**
     * Uses an intersection type
     */
    export class Intersection {
      public static acceptBoth(_param: IFoo & IBar): void {
        return;
      }

      private constructor() {}
    }

    /**
     * Has a method with a narrower return type in a subclass
     */
    export class CovariantBase {
      public create(): NumericValue {
        return new LibNumber(1);
      }
    }

    export class CovariantSub extends CovariantBase {
      public create(): LibNumber {
        return new LibNumber(2);
      }
    }

    /**
     * Has a type nested in its namespace
     */
    export class OuterClass {
      public readonly inner = new OuterClass.InnerClass();
    }

    export namespace OuterClass {
      export class InnerClass {
        public readonly value = 1;
      }
    }

    /**
     * Can only be created by subclasses
     */
    export abstract class ProtectedInitializer {
      protected constructor(public readonly name: string) {}
    }

    export class VariadicInitializer {
      public readonly values: number[];

      public constructor(...values: number[]) {
        this.values = values;
      }
    }

    /**
     * @stability external
     */
    export class ExternalClass {
      public static readonly STATIC_VALUE = 'static';
    }
  `,

  'documented.ts': `
    /**
     * Here's the first line of the TSDoc comment.
     *
     * This is the meat of the TSDoc comment. It may contain
     * multiple lines and multiple paragraphs.
     *
     * Multiple paragraphs are separated by an empty line.
     *
     * @example
     *
     *    x + 1
     */
    export class DocumentedClass {
      /**
       * Greet the indicated person.
       *
       * @param greetee The person to be greeted.
       * @returns A number that everyone knows very well
       */
      public greet(greetee: Greetee = {}): number {
        return greetee.name ? 42 : 0;
      }

      /**
       * Say ¡Hola!
       *
       * @experimental
       */
      public hola(): void {
        return;
      }
    }

    /**
     * These are some arguments you can pass to a method.
     */
    export interface Greetee {
      /**
       * The name of the greetee
       *
       * @default world
       */
      readonly name?: string;
    }

    /**
     * Old class
     *
     * @deprecated Use the new class
     */
    export class Old {
      /**
       * Doo wop that thing
       */
      public doAThing(): void {
        return;
      }
    }
  `,

  'submodule/index.ts': `
    export * as isolated from './isolated';

    export class MyClass {
      public readonly awesomeness = 9001;
    }

    export enum Awesomeness {
      AWESOME,
    }
  `,
  'submodule/README.md': `
Read you, read me
=================

This is the readme of the \`jsii-calc.submodule\` module.
`,
  'submodule/isolated.ts': `
    export class Kwargs {
      public static method(props?: KwargsProps): boolean {
        return !!props;
      }

      private constructor() {}
    }

    export interface KwargsProps {
      readonly extra?: string;
    }
  `,
  'submodule/isolated.README.md': `
Read you, read me
=================

This is the readme of the \`jsii-calc.submodule.isolated\` module.
`,
};
