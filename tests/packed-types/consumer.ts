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

createOptions<Person, 'person'>({
  hooks: {
    onChange(original, updated) {
      const before: Person = original;
      const after: Person = updated;
      return void [before, after];
    }
  },
  finderIncludes: {
    roster: {
      players: {
        authorized: true,
        complete: key => key.pk === 0,
        loadMany: async parents => parents.map(parent => ({ parent, items: [] }))
      }
    }
  }
});
createOptions<Person, 'person'>({
  // @ts-expect-error an included relationship must be explicitly authorized
  finderIncludes: { roster: { players: { complete: true } } }
});
