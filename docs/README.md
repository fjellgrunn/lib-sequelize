# @fjell/lib-sequelize · Integration

Connects Fjell Item operations to Sequelize models. Map keys to columns and references to associations. Enforce the complete key in a database constraint and pass the transaction to each related operation.

[npm 5.3.0](https://www.npmjs.com/package/@fjell/lib-sequelize/v/5.3.0) · [Release source](https://github.com/fjellgrunn/lib-sequelize/tree/3f686ff85bf2ff823a5d25ab3f625f80d1c6cfc3) · [Manifest](https://github.com/fjellgrunn/lib-sequelize/blob/3f686ff85bf2ff823a5d25ab3f625f80d1c6cfc3/package.json)

[Install](../guide/usage.md) · [API](../guide/integration.md) · [Verification](../guide/playbooks.md)

## Map Items to SQL tables

For an application table with account_id, entry_id and cents, a lookup must constrain both key columns. Declare a unique constraint on (account_id, entry_id). In Sequelize, configure the model’s primary attribute and associations explicitly. The native adapters use their own Item table format.

| API | Use |
| --- | --- |
| `createSequelizeLibrary` | Map primary and parent keys, fields and associations to a Sequelize model. |
| `wrapSequelizeInstance` | Use the adapter’s wrapper when working with a model instance through the library. |
| `createQueryObserver` | Collect bounded PostgreSQL query metrics within one authorized scope. Observation is opt-in. |

Install the driver for your dialect. Version 5.3.0 adds opt-in PostgreSQL query observation with createQueryObserver. It collects bounded metrics and leaves index changes to the operator.

### PostgreSQL query observation

Use [`createQueryObserver`](https://github.com/fjellgrunn/lib-sequelize/blob/working/agent/observation.md) to measure read queries in one trusted tenant and policy scope. It starts disabled. The [two-session test](https://github.com/fjellgrunn/lib-sequelize/blob/working/agent/postgres-observation.mjs) checks ordered pages, duplicate creation, rollback and disabling observation. The [PostgreSQL QuickStart](https://getfjell.com/example-adaptive.html) runs on synthetic data.

## Direct dependencies

Declared Fjell dependencies in the [release manifest](https://github.com/fjellgrunn/lib-sequelize/blob/3f686ff85bf2ff823a5d25ab3f625f80d1c6cfc3/package.json).

- [`@fjell/core`](https://getfjell.com/core.html?language=typescript) · `5.0.3`
- [`@fjell/lib`](https://getfjell.com/lib.html?language=typescript) · `5.0.4`
- [`@fjell/logging`](https://getfjell.com/logging.html?language=typescript) · `5.0.2`
- [`@fjell/registry`](https://getfjell.com/registry.html?language=typescript) · `5.0.3`
- [`@fjell/types`](https://getfjell.com/types.html?language=typescript) · `5.0.1`
- [`@fjell/validation`](https://getfjell.com/validation.html?language=typescript) · `5.0.3`

## Verify the release

1. Use an empty directory and the [example program](https://github.com/fjellgrunn/lib-sequelize/blob/working/docs/lib-sequelize.mjs). Check the output against the expected output.
2. Inspect the dependency tree with `npm ls @fjell/lib-sequelize` and confirm `5.3.0`. Match the installed version to the [release source](https://github.com/fjellgrunn/lib-sequelize/tree/3f686ff85bf2ff823a5d25ab3f625f80d1c6cfc3) before comparing behavior.
3. Insert entry 0 under two accounts and read each through a new connection. Exercise a rollback in a transaction, then verify both stored values. Check query count, result order and pagination with the actual dialect.

## Keep the foreign key when writing a row

The returned row retains merchantId and omits the populated merchant object. The input remains available to the caller. This mapping test uses no database. Install the driver for the Sequelize dialect before connecting.

Save [lib-sequelize.mjs](https://github.com/fjellgrunn/lib-sequelize/blob/working/docs/lib-sequelize.mjs) in an empty directory. Run the following with Node.js 22.14+ or 24 and npm.

```sh
npm install --save-exact @fjell/lib-sequelize@5.3.0
node lib-sequelize.mjs
```

```js
import { stripSequelizeReferenceItems } from "@fjell/lib-sequelize";

const entry = {
  merchantId: 0,
  merchant: { key: { kt: "merchant", pk: 0 }, name: "Example" },
  cents: 1250
};
const stored = stripSequelizeReferenceItems(entry, [
  { property: "merchant", column: "merchantId", kta: ["merchant"] }
]);
console.log(stored.merchantId, "merchant" in stored, "merchant" in entry);
```

Expected output

```text
0 false true
```

## Related APIs

- [Validate a change before writing](https://getfjell.com/lib.html?language=typescript)
- [Resolve an operation by coordinate](https://getfjell.com/registry.html?language=typescript)
- [Document paths and write conditions](https://getfjell.com/lib-firestore.html?language=typescript)

[API reference](https://getfjell.com/lib-sequelize.html?language=typescript) · [Diagram](https://getfjell.com/diagrams.html?language=typescript#flow-lib-sequelize) · [Dependencies](https://getfjell.com/architecture.html?language=typescript#part-lib-sequelize) · [Tests](https://getfjell.com/lib-sequelize.html?language=typescript#reference-check)

<details>
<summary>Earlier API examples and project notes</summary>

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

## Quick Start

### New SequelizeLibrary API (v4.4.12+)

```typescript
import { createRegistry } from '@fjell/registry';
import { createSequelizeLibrary, SequelizeLibrary } from '@fjell/lib-sequelize';
import { User } from './models/User'; // Your Sequelize model

// Create a SequelizeLibrary
const userLibrary: SequelizeLibrary<UserItem, 'user'> = createSequelizeLibrary(
  registry,
  { keyType: 'user' },
  [User], // Sequelize models
  {
    validators: {
      email: (email) => email.includes('@')
    },
    hooks: {
      beforeCreate: async (user) => {
        user.createdAt = new Date();
        return user;
      }
    }
  }
);

// Use the library
const users = await userLibrary.operations.all({});
const newUser = await userLibrary.operations.create({
  name: 'Alice Johnson',
  email: 'alice@example.com'
});

// Access Sequelize-specific features
console.log('Available models:', userLibrary.models.map(m => m.name));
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

### Reference Builder Errors

Reference definition errors show complete context:

```typescript
// Multiple key types error:
// "The ReferenceBuilder doesn't work with more than one key type yet.
//  Reference definition key types: [user, organization],
//  property: 'owner', column: 'ownerId'"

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

</details>
