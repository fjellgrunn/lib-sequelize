export type { SequelizeReferenceDefinition } from './ReferenceBuilder.js';
export { buildSequelizeReference, stripSequelizeReferenceItems } from './ReferenceBuilder.js';
export type { ItemReference } from './RefsAdapter.js';
export {
  addRefsToSequelizeItem,
  removeRefsFromSequelizeItem,
  buildKeyFromForeignKey,
  updateForeignKeysFromRefs,
  createRefsProxy
} from './RefsAdapter.js';

