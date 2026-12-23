/* eslint-disable indent */
import { FindMethod, FindOperationResult, FindOptions, Item, LocKeyArray } from "@fjell/types";
import { createFindWrapper } from "@fjell/core";
import { validateKeys } from "@fjell/validation";

import { Definition } from "../Definition.js";
import { addKey } from "../KeyMaster.js";
import { prepareFinderIncludes } from "../processing/FinderIncludes.js";
import { processRow } from "../RowProcessor.js";
import * as Library from "@fjell/lib";
import { Model, ModelStatic } from "sequelize";
import { stringifyJSON } from "../util/general.js";
import { transformSequelizeError } from "../errors/sequelizeErrorHandler.js";
import LibLogger from '../logger.js';

const logger = LibLogger.get('sequelize', 'ops', 'find');

export const getFindOperation = <
  V extends Item<S, L1, L2, L3, L4, L5>,
  S extends string,
  L1 extends string = never,
  L2 extends string = never,
  L3 extends string = never,
  L4 extends string = never,
  L5 extends string = never
>(
  models: ModelStatic<any>[],
  definition: Definition<V, S, L1, L2, L3, L4, L5>,
  registry: Library.Registry
): FindMethod<V, S, L1, L2, L3, L4, L5> => {

  const { options: { finders, references, aggregations } } = definition;

  return createFindWrapper(
    definition.coordinate,
    async (
      finder: string,
      finderParams?: Record<string, string | number | boolean | Date | Array<string | number | boolean | Date>>,
      locations?: LocKeyArray<L1, L2, L3, L4, L5> | [],
      findOptions?: FindOptions
    ): Promise<FindOperationResult<V>> => {
      try {
        const locs = locations ?? [];
        const params = finderParams ?? {};
        const locationFilters = locs.map(loc => `${loc.kt}=${loc.lk}`).join(', ') || 'none';
        logger.debug(
          `FIND operation called on ${models[0].name} with finder '${finder}' ` +
          `and ${locs.length} location filters: ${locationFilters}`
        );
        logger.default(`Find configured for ${models[0].name} using finder '${finder}' with ${Object.keys(params).length} params`);

        // Note that we execute the createFinders function here because we want to make sure we're always getting the
        // most up to date methods.
        if (!finders || !finders[finder]) {
          const availableFinders = finders ? Object.keys(finders) : [];
          logger.error(`No finders defined for library`, {
            operation: 'find',
            model: models[0]?.name,
            requestedFinder: finder,
            availableFinders,
            suggestion: availableFinders.length > 0
              ? `Use one of the available finders: ${availableFinders.join(', ')}`
              : 'Define finders in your library configuration',
            coordinate: JSON.stringify(definition.coordinate)
          });
          throw new Error(`No finders found. ${availableFinders.length > 0 ? `Available finders: ${availableFinders.join(', ')}` : 'No finders defined.'}`);
        }

        const finderMethod = finders[finder];
        if (!finderMethod) {
          const availableFinders = Object.keys(finders);
          logger.error(`Finder not found`, {
            operation: 'find',
            model: models[0]?.name,
            requestedFinder: finder,
            availableFinders,
            suggestion: `Use one of: ${availableFinders.join(', ')}`,
            coordinate: JSON.stringify(definition.coordinate)
          });
          throw new Error(`Finder '${finder}' not found. Available finders: ${availableFinders.join(', ')}`);
        }

        logger.trace(`[FIND] Executing finder '${finder}' on ${models[0].name} with params: ${stringifyJSON(params)}, locations: ${stringifyJSON(locs)}, options: ${stringifyJSON(findOptions)}`);
        const finderResult = await finderMethod(params, locs, findOptions);
        const { finderIncludes } = definition.options;
        const policies = finderIncludes && Object.hasOwn(finderIncludes, finder) ? finderIncludes[finder] : null;

        // A custom query is opaque. Never infer completeness or authorization from column presence.
        const processItems = async (items: V[]): Promise<V[]> => {
          const rows = items as (V & Model)[];
          const included = policies ? await prepareFinderIncludes(rows.map(row => {
            const values = row.get({ plain: true });
            const { key } = addKey(row, { ...values }, definition.coordinate.kta);
            return { key, values };
          }), locs, models[0], aggregations ?? [], policies) : null;
          return Promise.all(rows.map(async (row, index) => {
            const processed = await processRow(row, definition.coordinate.kta, references ?? [],
              aggregations ?? [], registry, void 0, included?.[index]);
            return validateKeys(processed, definition.coordinate.kta) as V;
          }));
        };

        if (finderResult && typeof finderResult === 'object' && 'items' in finderResult && 'metadata' in finderResult) {
          const optInResult = finderResult;
          const processedResults = optInResult.items && optInResult.items.length > 0
            ? await processItems(optInResult.items)
            : [];

          logger.debug(`[FIND] Finder opted-in, found ${processedResults.length} ${models[0].name} records using finder '${finder}' (total: ${optInResult.metadata.total})`);
          return {
            items: processedResults,
            metadata: optInResult.metadata
          };
        }

        // Legacy finder: process results as array
        const results = finderResult as V[];
        const processedResults = results && results.length > 0
          ? await processItems(results)
          : [];

        logger.debug(`[FIND] Legacy finder, found ${processedResults.length} ${models[0].name} records using finder '${finder}'`);
        // Return as FindOperationResult - createFindWrapper will apply post-processing pagination
        return {
          items: processedResults,
          metadata: {
            total: processedResults.length,
            returned: processedResults.length,
            offset: 0,
            hasMore: false
          }
        };
      } catch (error: any) {
        // Enhanced error logging before transforming
        logger.error('Error in find operation', {
          finder,
          finderParams: finderParams,
          locations: locations,
          findOptions,
          errorMessage: error?.message,
          errorName: error?.name,
          errorStack: error?.stack,
          errorCause: error?.cause,
          errorString: String(error),
          errorJSON: JSON.stringify(error, Object.getOwnPropertyNames(error))
        });
        console.error('ERROR in SequelizeLibrary find:', {
          finder,
          error: error?.message || String(error),
          stack: error?.stack
        });
        // Transform database errors
        throw transformSequelizeError(error, definition.coordinate.kta[0]);
      }
    }
  );
}
