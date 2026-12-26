export * from './Definition.js';
export * from './SequelizeLibrary.js';
export * from './SequelizeLibraryFactory.js';
export * from './Options.js';
export * from './Operations.js';
export * from './Registry.js';
export * as Contained from './contained/index.js';
export * as Primary from './primary/index.js';

// Export sequelize-specific coordinate functionality
export { createCoordinate, SCOPE_SEQUELIZE } from './Coordinate.js';
export type { Coordinate } from './Coordinate.js';

// Export Sequelize-specific reference handling
export * from './processing/ReferenceBuilder.js';

// Export Sequelize instance wrapper utilities
export * from './util/SequelizeInstanceWrapper.js';

// Bounded, request-scoped PostgreSQL observation
export { createQueryObserver } from './metrics/QueryObserver.js';
export type {
  QueryObserver, QueryObserverOptions, QueryObservation, QueryObservationSnapshot
} from './metrics/QueryObserver.js';
