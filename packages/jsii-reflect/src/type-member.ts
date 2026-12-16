import { Documentable } from './docs';
import type { Initializer as InitializerMember } from './initializer';
import type { Method as MethodMember } from './method';
import type { Property as PropertyMember } from './property';
import { SourceLocatable } from './source';

export interface TypeMember extends Documentable, SourceLocatable {
  name: string;
  abstract: boolean;

  kind: MemberKind;
  protected?: boolean;
}

export enum MemberKind {
  Initializer = 'initializer',
  Method = 'method',
  Property = 'property',
}

export function isInitializer(x: TypeMember): x is InitializerMember {
  return x.kind === MemberKind.Initializer;
}

export function isMethod(x: TypeMember): x is MethodMember {
  return x.kind === MemberKind.Method;
}

export function isProperty(x: TypeMember): x is PropertyMember {
  return x.kind === MemberKind.Property;
}
