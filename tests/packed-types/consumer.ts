import { createRegistry } from '@fjell/lib';
import type { Item } from '@fjell/types';
import { createCoordinate, createOptions, createSequelizeLibrary } from '@fjell/lib-sequelize';

type Person = Item<'person'>;
const registry = createRegistry();
const coordinate = createCoordinate(['person']);
const options = createOptions<Person, 'person'>({ deleteOnRemove: true });
const library = createSequelizeLibrary<Person, 'person'>(registry, coordinate, [], options);
library.operations;
// @ts-expect-error deleteOnRemove must be boolean
createOptions<Person, 'person'>({ deleteOnRemove: 'yes' });
