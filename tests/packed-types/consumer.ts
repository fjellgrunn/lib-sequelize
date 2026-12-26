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

import { createQueryObserver, type QueryObservation } from '@fjell/lib-sequelize';
import { DataTypes, Sequelize } from 'sequelize';
const db = new Sequelize({ dialect: 'postgres' });
const PersonRow = db.define('person', { name: DataTypes.STRING });
const tenantPolicy = Symbol();
const observer = createQueryObserver({ scope: tenantPolicy, models: [PersonRow] });
const observed: Promise<number> = observer.run(tenantPolicy, () => 0);
const collected: QueryObservation[] = observer.snapshot().events;
void [observed, collected];
observer.stop();
// @ts-expect-error a caller-supplied tenant name cannot identify the trusted scope
observer.run('tenant-name', () => 1);
