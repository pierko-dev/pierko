const PIERKO_OBJECT = Symbol('pierko:object');

export abstract class PierkoObject {
  static readonly [PIERKO_OBJECT] = true;

  declare readonly [PIERKO_OBJECT]: true;

  static create<T extends PierkoObject>(this: new () => T, data?: Partial<T>): T {
    return Object.assign(new this(), data);
  }
}

export type PierkoObjectClass<T extends object = object> = (new () => PierkoObject & T) & {
  create(data?: Partial<PierkoObject & T>): PierkoObject & T;
} & typeof PierkoObject;

export const isPierkoObject = (Class: unknown): Class is typeof PierkoObject =>
  typeof Class === 'function' && PIERKO_OBJECT in Class && Class[PIERKO_OBJECT] === true;
