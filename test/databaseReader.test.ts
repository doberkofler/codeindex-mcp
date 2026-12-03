import {mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {describe, expect, it, vi, type MockInstance} from 'vitest';
import {IndexDatabase} from '../src/core/storage/database.ts';
import {scopedFactIdOf} from '../src/core/storage/factIdentity.ts';
import {publishGeneration} from './helpers/statistics.ts';

const GENERATION_ID = 'generation-1';
const SYMBOL_ID = scopedFactIdOf('typescript', 'symbol-0');

type PrepareSpyType = MockInstance<DatabaseSync['prepare']>;

// Compare the first appearance of each handle without inspecting closed native objects.
const connectionId = (prepare: PrepareSpyType): number => {
	const {contexts} = prepare.mock;
	return contexts.indexOf(contexts.at(-1));
};

const queryDefinition = (database: IndexDatabase, prepare: PrepareSpyType): Readonly<{connection: number; plan: readonly string[]}> =>
	database.readSnapshot(() => {
		expect(database.getPublishedGeneration()).toMatchObject({id: GENERATION_ID, revision: 1});
		expect(database.definitionSitesForSymbol(GENERATION_ID, SYMBOL_ID)).toHaveLength(1);
		const [sql] = prepare.mock.lastCall ?? [];
		if (sql === undefined || !sql.includes('from definition_site d')) {
			throw new Error('Expected the definition-site lookup');
		}

		return {connection: connectionId(prepare), plan: database.explainQueryPlan(sql, [GENERATION_ID, SYMBOL_ID])};
	});

describe('IndexDatabase query-only reader', () => {
	it.each(['before', 'during'] as const)('uses the published definition-site plan when publication commits %s snapshot startup', (timing) => {
		const directory = mkdtempSync(path.join(tmpdir(), 'code-index-db-read-only-'));
		const databasePath = path.join(directory, 'index.sqlite');
		const writer = IndexDatabase.open(databasePath);
		const reader = IndexDatabase.openReadOnly(databasePath);
		const prepare = vi.spyOn(DatabaseSync.prototype, 'prepare');
		const intercept = vi.spyOn(DatabaseSync.prototype, 'exec');
		const publish = (): void => {
			publishGeneration(writer, GENERATION_ID, 1200);
		};

		try {
			expect(reader.readSnapshot(() => reader.getPublishedGeneration())).toBeNull();
			const emptyConnection = connectionId(prepare);
			if (timing === 'before') {
				publish();
			} else {
				intercept.mockImplementationOnce(function beginAndPublish(this: DatabaseSync, sql: string) {
					if (sql !== 'begin') {
						throw new Error(`Expected the snapshot to begin; received ${sql}`);
					}
					intercept.mockRestore();
					this.exec(sql);
					publish();
				});
			}

			const first = queryDefinition(reader, prepare);
			const fresh = IndexDatabase.openReadOnly(databasePath);

			try {
				const freshConnection = connectionId(prepare);
				const baseline = queryDefinition(fresh, prepare);
				expect(baseline.plan).toContain('SEARCH d USING INDEX definition_site_by_symbol (symbol_key=?)');
				expect(first.plan).toStrictEqual(baseline.plan);
				expect(first.connection).not.toBe(emptyConnection);
				expect(queryDefinition(reader, prepare).connection).toBe(first.connection);
				expect(baseline.connection).toBe(freshConnection);
				expect(queryDefinition(fresh, prepare).connection).toBe(freshConnection);
			} finally {
				fresh.close();
			}
		} finally {
			intercept.mockRestore();
			prepare.mockRestore();
			reader.close();
			writer.close();
			rmSync(directory, {recursive: true, force: true});
		}
	});
});
