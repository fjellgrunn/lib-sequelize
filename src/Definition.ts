import { Item, ItemTypeArray } from '@fjell/types';
import { createOptions, Options } from './Options.js';
import LibLogger from './logger.js';
import { createCoordinate } from './Coordinate.js';

const logger = LibLogger.get('lib-sequelize', 'Definition');

export interface Definition<
  V extends Item<S, L1, L2, L3, L4, L5>,
  S extends string,
  L1 extends string = never,
  L2 extends string = never,
  L3 extends string = never,
  L4 extends string = never,
  L5 extends string = never
> {
  coordinate: import('@fjell/core').Coordinate<S, L1, L2, L3, L4, L5>;
  options: Options<V, S, L1, L2, L3, L4, L5>;
}

export const createDefinition = <
  V extends Item<S, L1, L2, L3, L4, L5>,
  S extends string,
  L1 extends string = never,
  L2 extends string = never,
  L3 extends string = never,
  L4 extends string = never,
  L5 extends string = never
>(
    kta: ItemTypeArray<S, L1, L2, L3, L4, L5>,
    scopes: string[],
    libOptions?: Partial<Options<V, S, L1, L2, L3, L4, L5>>,
  ): Definition<V, S, L1, L2, L3, L4, L5> => {
  logger.debug('createDefinition', { kta, scopes, libOptions });
  const coordinate = createCoordinate(kta, scopes);
  const options = createOptions<V, S, L1, L2, L3, L4, L5>(libOptions);

  return {
    coordinate,
    options,
  }
}
