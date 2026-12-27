[![Fjell Sequelize · TypeScript. Relational storage.](https://raw.githubusercontent.com/fjellgrunn/.github/852d51c72c2be6148576036a765d66b113c54f45/art/lib-sequelize.jpg)](https://getfjell.com/lib-sequelize.html?language=typescript)

[Field guide](https://getfjell.com/lib-sequelize.html?language=typescript) · [Diagram](https://getfjell.com/diagrams.html?language=typescript#flow-lib-sequelize) · [Connections](https://getfjell.com/architecture.html?language=typescript#part-lib-sequelize) · [For agents](https://getfjell.com/agents.html)

# @fjell/lib-sequelize

**Release 5.4.0** · [Store Decisions in Sequelize](DECISIONS.md) with `@fjell/lib-sequelize/decisions`.

> Keep a relational source of truth. Try the same local ID under two parents and check containment again after a transaction rolls back.

## Optional PostgreSQL observation in 5.3.0

Use [createQueryObserver](agent/observation.md) to measure ordinary reads
inside one trusted tenant and policy scope. It defaults to off, retains bounded
redacted samples in memory and cannot change a query or database. The
[two-session check](agent/postgres-observation.mjs) covers owner zero, ordered
pagination, duplicate creation, rollback and the kill switch.

## Can a direct save slip past a hook boundary?

**[@fjell/lib-sequelize@5.4.0](https://github.com/fjellgrunn/lib-sequelize/releases/tag/v5.4.0) · Node.js 22 + 24**

The direct save was blocked. PGlite restored shirt 7 on rollback.

[Run the example](guide/usage.md) · [View source](https://github.com/fjellgrunn/example-node/blob/a67a9797ed28874a4d0cb6c7c2512ea2673ae076/examples/lib-sequelize.mts) · [Agent playbook](guide/playbooks.md) · [When to use it](guide/index.md)

PGlite provides a single local PostgreSQL session. The wrapper emits an expected diagnostic. Test multi-session locking, deployed dialects and actual application hooks separately.

> The project notes below span earlier releases. Use the pinned example for a clean install.

Sequelize integration for the Fjell ecosystem providing database-specific implementations for relational databases.

## New Architecture (v4.4.12+)

This library now uses the new **SequelizeLibrary** architecture that extends `@fjell/lib`:

```
fjell-registry.Instance
  ↓ extends
fjell-lib.Library
  ↓ extends
fjell-lib-sequelize.SequelizeLibrary
```

## Installation

```bash
npm install @fjell/lib-sequelize @fjell/lib @fjell/registry sequelize
```

### Dependency security

Version 5 requires Node.js 22 or newer. Starting with 5.1, SQLite is no
longer installed as a runtime dependency: select and install the driver for
**your** Sequelize dialect in your application. Existing SQLite users must
explicitly supply a compatible `sqlite3` driver; PostgreSQL users supply `pg`
and any other driver required by their Sequelize configuration. Validate your
chosen driver, supported platforms, database migrations and operations before
upgrading.

The upstream [node-sqlite3 repository](https://github.com/TryGhost/node-sqlite3)
is archived. `sqlite3@6.0.1` resolves a vulnerable `tar` 7 dependency in an
ordinary install; do not install it without assessing and mitigating that
risk. Sequelize 6 also resolves an affected `uuid` version: the moderate
[GHSA-w5hq-g745-h8pq](https://github.com/advisories/GHSA-w5hq-g745-h8pq)
concerns insufficient bounds checks in the v3/v5/v6 APIs with supplied buffers.
Sequelize's use of other UUID APIs is not a guarantee of safety for your
application or its other dependencies.

Repository overrides do **not** propagate to consumers. Independent testing of
SQLite on Node 22 and 24 used the following application-root npm overrides,
with SQLite CRUD, zero-ID duplicate protection and removal. This is an example
of a tested configuration, not a blanket safety or compatibility guarantee:

```json
{
  "overrides": {
    "sqlite3": { "tar": "^8.1.9" },
    "sequelize": { "uuid": "^11.1.1" }
  }
}
```

These replacements can fall outside upstream's declared dependency ranges.
Merge them with any existing root overrides under npm's rules, test your own
install and database workload, and run both `npm audit` and
`npm audit --omit=dev` on the actual application and each dialect-driver
graph. Other package managers have different mechanisms. Monitor upstream
advisories and driver maintenance; an audit of the default graph does not
cover optional drivers.

## Quick Start

The following executable ESM example uses an in-memory SQLite database. Install
`sqlite3` in your application and assess the driver risks and application-root
mitigations described above before running it. The `isDeleted` field supports
the default soft-delete behavior; removal marks the row rather than deleting it.

```javascript
import { createRegistry } from '@fjell/lib';
import { createCoordinate, createOptions, createSequelizeLibrary } from '@fjell/lib-sequelize';
import { Sequelize, DataTypes } from 'sequelize';

const sequelize = new Sequelize({ dialect: 'sqlite', storage: ':memory:', logging: false });
try {
  const User = sequelize.define('User', {
    id: { type: DataTypes.STRING, primaryKey: true },
    name: { type: DataTypes.STRING, allowNull: false },
    email: { type: DataTypes.STRING, allowNull: false },
    isDeleted: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  }, { timestamps: false });
  await sequelize.sync();

  const userLibrary = createSequelizeLibrary(
    createRegistry(), createCoordinate(['user']), [User], createOptions({})
  );
  await userLibrary.operations.create({ id: 'user-1', name: 'Alice Johnson', email: 'alice@example.com' });
  const key = { kt: 'user', pk: 'user-1' };
  console.log(await userLibrary.operations.get(key));
  await userLibrary.operations.update(key, { name: 'Alice Smith' });
  await userLibrary.operations.remove(key);
  console.log('Soft-deleted:', (await User.findByPk('user-1')).get('isDeleted'));
} finally {
  await sequelize.close();
}
```



## Features

### SequelizeLibrary Extends Library

The `SequelizeLibrary` interface adds:
- **models**: Array of Sequelize model classes
- **All Library features**: operations, options, coordinate, registry

```typescript
interface SequelizeLibrary<T, S> extends Library<T, S> {
  models: ModelStatic<any>[];
}
```

### Database Operations

Built-in operations automatically use your Sequelize models:

```typescript
// CRUD operations use Sequelize under the hood
await userLibrary.operations.create(userData);
await userLibrary.operations.find({ filter: { email: 'alice@example.com' } });
await userLibrary.operations.update(['user-123'], { name: 'Alice Smith' });
await userLibrary.operations.remove(['user-123']);

// Advanced queries
await userLibrary.operations.all({
  filter: { status: 'active' },
  sort: { createdAt: -1 },
  limit: 10
});
```

### Model Integration

Your Sequelize models are automatically integrated:

```typescript
// Define your Sequelize model
const User = sequelize.define('User', {
  id: { type: DataTypes.UUID, primaryKey: true },
  name: { type: DataTypes.STRING, allowNull: false },
  email: { type: DataTypes.STRING, unique: true }
});

// Create SequelizeLibrary with the model
const userLibrary = createSequelizeLibrary(
  registry,
  { keyType: 'user' },
  [User], // Pass your models here
  options
);

// Operations automatically use the User model
const users = await userLibrary.operations.all({}); // SELECT * FROM users
```

## Advanced Usage

### Multiple Models

```typescript
import { User, UserProfile, UserSettings } from './models';

const userLibrary = createSequelizeLibrary(
  registry,
  { keyType: 'user' },
  [User, UserProfile, UserSettings], // Multiple related models
  {
    hooks: {
      afterCreate: async (user) => {
        // Automatically create profile and settings
        await UserProfile.create({ userId: user.id });
        await UserSettings.create({ userId: user.id });
      }
    }
  }
);
```

### Custom Operations

```typescript
import { createOperations } from '@fjell/lib-sequelize';

const customOperations = createOperations([User], coordinate, registry, {
  // Custom business logic
  actions: {
    activate: async (keys, params) => {
      const user = await User.findByPk(keys[0]);
      user.status = 'active';
      user.activatedAt = new Date();
      await user.save();
      return { success: true };
    }
  },

  // Custom analytics
  facets: {
    userStats: async (query, options) => {
      const users = await User.findAll();
      return {
        total: users.length,
        active: users.filter(u => u.status === 'active').length,
        byRegion: groupBy(users, 'region')
      };
    }
  }
});
```

### Hierarchical Data

Support for contained items with location hierarchies:

```typescript
// Department library with location hierarchy
const deptLibrary = createSequelizeLibrary(
  registry,
  { keyType: 'department' },
  [Department],
  options
);

// Query departments by location
const usDepartments = await deptLibrary.operations.all({}, ['us', 'usa']);
const westCoastDepts = await deptLibrary.operations.all({}, ['us', 'west']);
```

## Migration Guide

### From v4.4.11 and earlier

1. **No breaking changes** - existing code continues to work
2. **Optional migration** to new naming:

```typescript
// Clean Library architecture
import { createSequelizeLibrary, SequelizeLibrary } from '@fjell/lib-sequelize';
```

3. **Benefits of the new architecture**:
   - Clear naming that shows inheritance hierarchy
   - Better TypeScript autocomplete and documentation
   - Future-proof as the ecosystem evolves

### Simple Setup

Use the SequelizeLibrary for all new development:

```typescript
// Clean, consistent API
const userLibrary = createSequelizeLibrary(registry, coordinate, models, options);
const orderLibrary = createSequelizeLibrary(registry, orderCoordinate, orderModels, orderOptions);
```

## Architecture Benefits

1. **Clear Inheritance**: Shows how SequelizeLibrary extends Library
2. **Type Safety**: Full TypeScript support throughout the hierarchy
3. **Database Focus**: SequelizeLibrary is clearly Sequelize-specific
4. **Extensibility**: Easy to add new database-specific libraries
5. **Clean API**: Consistent naming and patterns across all libraries

## Error Handling

@fjell/lib-sequelize provides detailed error messages to help with debugging configuration issues:

### Improved Error Context

All error messages now include relevant context:

```typescript
// Example: Reference configuration error
try {
  await userLibrary.operations.create({
    name: 'Alice',
    organizationId: 'invalid-org'
  });
} catch (error) {
  // Error now shows:
  // "Reference organization is not supported on model 'User', column 'organizationId' not found.
  //  Available columns: [id, name, email, createdAt, updatedAt].
  //  Reference query: {"kt":"organization","pk":"invalid-org"}"
}
```

### Reference Builder Features

#### Multikey References (NEW)

The ReferenceBuilder now supports references to composite item types using just the primary key:

```typescript
// Reference a composite item ['step', 'phase'] using just stepId
references: [{
  column: 'stepId',
  kta: ['step', 'phase'],  // Composite item type
  property: 'step'
}]
```

**Key Assumption**: The primary key of the first key type in the composite is unique and can be used to retrieve the full composite item. This works because:

- Relational database primary keys are always unique by definition
- Each Step has a unique ID regardless of its phase association
- The composite nature is for logical organization, not physical uniqueness

**For fjell-lib-firestore**: This requires an index on the subdocument to enable retrieval by primary key alone.

#### Reference Builder Errors

Reference definition errors show complete context:

```typescript
// Missing dependency error:
// "This model definition has a reference definition, but the dependency is not present in registry.
//  Reference property: 'organization', missing key type: 'organization', column: 'organizationId'"
```

### Location Key Errors

Location key resolution errors include helpful details:

```typescript
// "Location key 'department' cannot be resolved on model 'User' or through its relationships.
//  Key type array: [user, department, organization].
//  Available associations: [profile, settings, posts]"
```

## Examples

See the `examples/` directory for complete working examples:
- Basic Sequelize integration
- Error handling and debugging
- Reference handling between libraries
- **Multikey reference handling** (NEW) - demonstrates composite item references
- Advanced business logic
- Multi-model applications
- Location-based data organization

## TypeScript Support

Full TypeScript support with proper type inference:

```typescript
import { Item } from '@fjell/core';

interface User extends Item<'user'> {
  id: string;
  name: string;
  email: string;
}

const userLibrary: SequelizeLibrary<User, 'user'> = createSequelizeLibrary(
  registry,
  { keyType: 'user' },
  [UserModel],
  options
);

// Full type safety
const user: User = await userLibrary.operations.create({
  name: 'Alice',
  email: 'alice@example.com'
});
```

## Next Steps

- Check out `@fjell/lib-firestore` for Firestore integration
- See `@fjell/lib` for core Library functionality
- Read `@fjell/registry` for base coordination features

## Authorized includes in custom finders

A Sequelize join can be filtered, incomplete or visible to a different principal.
By default a custom finder still uses the registered child library. To reuse
a complete authorized aggregation, declare its name **for that finder**.

```ts
const options = createOptions<Team, "team">({
  finders: { roster: findTeamsWithAuthorizedPlayers },
  aggregations: [{ property: "players", kta: ["player", "team"], cardinality: "many" }],
  finderIncludes: {
    roster: {
      players: {
        authorized: true,
        complete: true,
        loadMany: loadAuthorizedPlayers
      }
    }
  }
})
```

`authorized: true` is an assertion by trusted application code. Never populate
this configuration from request parameters. Apply the same authorization,
projection and ordering rules in the finder and in the batch loader. Use
`complete: false` for filtered or paged associations, or a predicate on the
parent key if only certain groups are complete. A complete empty array is
preserved and needs no follow-up read.

`loadMany(parents)` receives distinct full parent keys in one call per
aggregation and must return one `{ parent, items }` group per key, including
empty arrays. Group order is immaterial. Each child must identify every
owner using the association's foreign key and ancestor `<type>Id` attributes,
or a matching Fjell `key.loc`. Use `ownerFields` in immediate-parent-first
order for nonstandard column names. String and numeric IDs are distinct.
With an explicit policy, a missing or mismatched group requires the loader.
An omitted group, wrong owner or duplicate batch result fails the read.
For a single association use zero or one child per group.

### Write identity and hooks

A create accepts a Fjell key either through `options.key` or as the nested
`item.key` sent over HTTP. The adapter validates both against any route
locations and explicit identifiers before mapping the key to the model.
A matching numeric zero is preserved. The nested key is never passed as
a SQL column. Creation remains an insert, so a duplicate primary key
cannot overwrite an existing row. The application must authorize any
client-supplied key.

A target key, an item key, explicit foreign keys, populated references and
ordered location columns must agree when supplied together. The adapter
compares identifiers exactly. For integer columns only, a safe integer also
matches its exact decimal URL representation. For example, 0 matches "0" but
never "00", and text columns retain strict comparisons. An omitted
reference leaves its column alone. Explicit null can detach an optional
relationship, but cannot detach the owner of a contained record.

The public library checks these claims before reading the previous row or
running hooks. The adapter checks hook output again before persistence.
An update hook can use `onChange(previous, current)` to compare the old and
new rows. Application authorization and transactions remain necessary.
