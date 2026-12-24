/* eslint-disable indent */

import { AllItemTypeArrays, Item } from "@fjell/types";
import { Model } from "sequelize";

import LibLogger from "./logger.js";
import { addKey } from "./KeyMaster.js";
import { AggregationDefinition, SequelizeReferenceDefinition } from "./Options.js";
import * as Library from "@fjell/lib";
import {
  buildAggregation,
  contextManager,
  createOperationContext,
  OperationContext
} from "@fjell/lib";
import { stringifyJSON } from "./util/general.js";
import { populateEvents } from "./EventCoordinator.js";
import { buildSequelizeReference } from "./processing/ReferenceBuilder.js";
import { addRefsToSequelizeItem } from "./processing/RefsAdapter.js";
import { addAggsToItem } from "./processing/AggsAdapter.js";

const logger = LibLogger.get('sequelize', 'RowProcessor');

// Re-export types and functions from @fjell/lib for backwards compatibility
export type { OperationContext as ProcessingContext, OperationContext };
export { createOperationContext as createProcessingContext, createOperationContext, contextManager };

export const processRow = async <S extends string,
  L1 extends string = never,
  L2 extends string = never,
  L3 extends string = never,
  L4 extends string = never,
  L5 extends string = never>(
    row: Model<any, any>,
    keyTypes: AllItemTypeArrays<S, L1, L2, L3, L4, L5>,
    referenceDefinitions: SequelizeReferenceDefinition[],
    aggregationDefinitions: AggregationDefinition[],
    registry: Library.Registry,
    context?: OperationContext,
    includedAggregations?: string[] | ReadonlyMap<string, unknown>,
    includedReferences?: string[]
  // eslint-disable-next-line max-params
  ): Promise<Item<S, L1, L2, L3, L4, L5>> => {
  logger.default('Processing Row', { row });

  // Use provided context or create new one
  const operationContext = context || createOperationContext();

  // Process the row within the context to ensure all operations share the same context
  return contextManager.withContext(operationContext, async () => {
    let item = row.get({ plain: true }) as any;
    const loaded = includedAggregations && !Array.isArray(includedAggregations) ? includedAggregations : null;
    if (loaded) item = { ...item, ...Object.fromEntries(loaded) };
    logger.default('Adding Key to Item with Key Types: %s', stringifyJSON(keyTypes));
    item = addKey(row, item, keyTypes);
    item = populateEvents(item);
    logger.default('Key Added to Item: %s', stringifyJSON(item.key));

    // Mark this item as in progress to detect circular references
    operationContext.markInProgress(item.key);

    try {
      if (referenceDefinitions && referenceDefinitions.length > 0) {
        // Process all references in parallel for better performance
        // Each reference reads from a different column and writes to a different property,
        // so they can safely run in parallel without race conditions
        const referenceStartTime = typeof performance !== 'undefined' ? performance.now() : Date.now();
        const referencePromises = referenceDefinitions.map(async (referenceDefinition) => {
          // Check if this reference was already loaded via INCLUDE (N+1 prevention)
          const alreadyLoaded = includedReferences &&
                               includedReferences.includes(referenceDefinition.property) &&
                               typeof item[referenceDefinition.property] !== 'undefined';

          if (alreadyLoaded) {
            logger.default(
              `Skipping buildSequelizeReference for '${referenceDefinition.property}' - already loaded via INCLUDE (N+1 prevention)`,
              {
                property: referenceDefinition.property,
                itemType: item.key.kt,
                hasData: item[referenceDefinition.property] ? 'loaded' : 'undefined'
              }
            );
            // Data is already on the item, RefsAdapter will move it to refs structure
            return item;
          } else {
            logger.default('Processing Reference for %s to %s', item.key.kt, stringifyJSON(referenceDefinition.kta));
            // buildSequelizeReference modifies item in place, but each modifies a different property
            // so parallel execution is safe
            return buildSequelizeReference(item, referenceDefinition, registry, operationContext);
          }
        });

        // Wait for all references to load in parallel
        await Promise.all(referencePromises);

        const referenceDuration = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - referenceStartTime;
        if (referenceDuration > 100) {
          logger.debug(`⏱️ REFERENCE_BUILDER_PERF: Loaded ${referenceDefinitions.length} references in parallel for ${item.key.kt} - ${referenceDuration.toFixed(2)}ms`);
        }
      }
      if (aggregationDefinitions && aggregationDefinitions.length > 0) {
        for (const aggregationDefinition of aggregationDefinitions) {
          // Check if this aggregation was already loaded via INCLUDE (Option C optimization)
          const alreadyLoaded = loaded?.has(aggregationDefinition.property) ||
            (Array.isArray(includedAggregations) && includedAggregations.includes(aggregationDefinition.property) &&
              typeof item[aggregationDefinition.property] !== 'undefined');

          if (alreadyLoaded) {
            logger.default(
              `Skipping buildAggregation for '${aggregationDefinition.property}' - already loaded via INCLUDE (N+1 prevention)`,
              {
                property: aggregationDefinition.property,
                itemType: item.key.kt,
                hasData: Array.isArray(item[aggregationDefinition.property])
                  ? `${item[aggregationDefinition.property].length} items`
                  : 'single item'
              }
            );
            // Data is already on the item, AggsAdapter will move it to aggs structure
          } else {
            logger.default('Processing Aggregation for %s from %s', item.key.kt, stringifyJSON(aggregationDefinition.kta));
            item = await buildAggregation(item, aggregationDefinition, registry, operationContext);
          }
        }
      }

      // Cache the fully processed item
      operationContext.setCached(item.key, item);
    } finally {
      // Mark this item as complete
      operationContext.markComplete(item.key);
    }

    // Automatically add refs structure before returning (transparent wrapper)
    // This ensures items leaving the Sequelize library always have Firestore-style refs structure
    if (referenceDefinitions && referenceDefinitions.length > 0) {
      item = addRefsToSequelizeItem(item, referenceDefinitions);
      logger.default('Added refs structure to item (transparent wrapper)', { key: item.key });
    }

    // Automatically add aggs structure before returning (transparent wrapper)
    // This ensures items leaving the Sequelize library always have unified aggs structure
    if (aggregationDefinitions && aggregationDefinitions.length > 0) {
      item = addAggsToItem(item, aggregationDefinitions);
      logger.default('Added aggs structure to item (transparent wrapper)', { key: item.key });
    }

    logger.default('Processed Row: %j', stringifyJSON(item));
    return item as Item<S, L1, L2, L3, L4, L5>;
  });
};
