import {rmSync, writeFileSync} from 'node:fs';
import path from 'node:path';
import {DatabaseSync, type SQLOutputValue} from 'node:sqlite';

import {describe, expect, it} from 'vitest';

import {type ConfigType} from '../src/core/config/config.ts';
import {buildGeneration} from '../src/core/generation/buildGeneration.ts';
import {IndexDatabase} from '../src/core/storage/database.ts';
import {testAdaptersFor} from './helpers/adapters.ts';
import {createFixtureConfig, silentLogger, type FixtureProjectType} from './helpers/fixture.ts';

const FACT_TABLES = [
	'file',
	'project_context',
	'symbol',
	'symbol_context',
	'symbol_name',
	'symbol_name_context',
	'symbol_name_site',
	'surface_binding_origin',
	'occurrence',
	'occurrence_context',
	'definition_site',
	'dependency_edge',
	'dependency_binding',
	'diagnostic',
	'build_stats',
] as const;

const REFERENCE_COLUMNS: Readonly<Record<string, string>> = {
	enclosing_symbol_key: 'symbol_key',
	root_symbol_name_key: 'symbol_name_key',
	source_file_key: 'file_key',
	target_file_key: 'file_key',
};

const identityMap = (reader: DatabaseSync, sql: string): ReadonlyMap<SQLOutputValue, SQLOutputValue> =>
	new Map(
		reader
			.prepare(sql)
			.all()
			.map(({key, identity}) => [key ?? null, identity ?? null]),
	);

const snapshotFacts = (config: ConfigType): Readonly<Record<string, readonly string[]>> => {
	using reader = new DatabaseSync(config.databasePath, {readOnly: true});
	const identities = new Map([
		['generation_key', identityMap(reader, "select generation_key as key, state as identity from generation where state = 'published'")],
		['file_key', identityMap(reader, 'select file_key as key, path as identity from file')],
		['context_key', identityMap(reader, 'select context_key as key, json_array(adapter_id, name) as identity from project_context')],
		['symbol_key', identityMap(reader, 'select symbol_key as key, id as identity from symbol')],
		['symbol_name_key', identityMap(reader, 'select symbol_name_key as key, binding_id as identity from symbol_name')],
		['edge_key', identityMap(reader, 'select edge_key as key, id as identity from dependency_edge')],
		['definition_site_key', identityMap(reader, 'select definition_site_key as key, site_id as identity from definition_site')],
		[
			'occurrence_key',
			identityMap(reader, 'select occurrence_key as key, json_array(symbol_id_order, path_order, start_offset, role) as identity from occurrence'),
		],
	]);

	return Object.fromEntries(
		FACT_TABLES.map((table) => [
			table,
			reader
				.prepare(`select * from ${table}`)
				.all()
				.map((row) => JSON.stringify(Object.entries(row).map(([column, value]) => identities.get(REFERENCE_COLUMNS[column] ?? column)?.get(value) ?? value)))
				.sort(),
		]),
	);
};

type FanoutFixtureType = Readonly<{
	adapter: string;
	fixture: string;
	projects: readonly FixtureProjectType[] | undefined;
	hub: string;
	hubSource: string;
	hubAddition: string;
	obsolete: string;
	obsoleteSource: string;
	consumer: (index: number) => string;
	consumerSource: (index: number, includeObsolete: boolean) => string;
}>;

const typescript: FanoutFixtureType = {
	adapter: 'typescript',
	fixture: 'simple-project',
	projects: undefined,
	hub: 'src/factHub.ts',
	hubSource: 'export const shared = 1;\n',
	hubAddition: 'export const unrelated = 2;\n',
	obsolete: 'src/factObsolete.ts',
	obsoleteSource: 'export const obsolete = 3;\n',
	consumer: (index) => `src/factConsumer${String(index)}.ts`,
	consumerSource: (index, includeObsolete) =>
		`import {shared} from './factHub';\n${includeObsolete ? "import {obsolete} from './factObsolete';\n" : ''}` +
		`export const consumer${String(index)} = shared${includeObsolete ? ' + obsolete' : ''};\n`,
};

const oracle: FanoutFixtureType = {
	adapter: 'oracle',
	fixture: 'oracle-project',
	projects: [{name: 'app', project: 'oracle-index.json'}],
	hub: 'database/fact_hub.sql',
	hubSource: 'CREATE TABLE fact_hub (id NUMBER PRIMARY KEY);\n',
	hubAddition: 'CREATE TABLE unrelated (id NUMBER PRIMARY KEY);\n',
	obsolete: 'database/fact_obsolete.sql',
	obsoleteSource: 'CREATE TABLE fact_obsolete (id NUMBER PRIMARY KEY);\n',
	consumer: (index) => `database/fact_consumer_${String(index)}.prc`,
	consumerSource: (index, includeObsolete) =>
		`CREATE OR REPLACE PROCEDURE fact_consumer_${String(index)} AS
			l_count NUMBER;
		BEGIN
			SELECT COUNT(*) INTO l_count FROM fact_hub;
			${includeObsolete ? 'SELECT COUNT(*) INTO l_count FROM fact_obsolete;' : ''}
		END;
		/\n`,
};

describe('fine-grained fact revision parity', () => {
	it.each([typescript, oracle])('publishes the same $adapter facts as a clean rebuild after a hub edit and file removal', async (fixture) => {
		const {config, cleanup} = createFixtureConfig(fixture.fixture, fixture.projects, fixture.adapter);
		const clean = {...config, databasePath: path.join(config.storageDirectory, 'clean.sqlite')};
		const context = {rootDir: config.rootDir, projectId: config.projectId};
		const buildOptions = {logger: silentLogger, adapters: testAdaptersFor(config)};
		const write = (file: string, source: string): void => {
			writeFileSync(path.join(config.rootDir, file), source);
		};

		try {
			write(fixture.hub, fixture.hubSource);
			write(fixture.obsolete, fixture.obsoleteSource);
			for (let index = 0; index < 12; index += 1) {
				write(fixture.consumer(index), fixture.consumerSource(index, index === 0));
			}

			const database = IndexDatabase.open(config.databasePath, context);
			const cleanDatabase = IndexDatabase.open(clean.databasePath, context);
			try {
				const initial = await buildGeneration({...buildOptions, config, database});
				write(fixture.hub, `${fixture.hubSource}${fixture.hubAddition}`);
				rmSync(path.join(config.rootDir, fixture.obsolete));
				write(fixture.consumer(0), fixture.consumerSource(0, false));
				const revised = await buildGeneration({...buildOptions, config, database});
				// A clean rebuild also starts with a cold compiler session.
				for (const adapter of buildOptions.adapters.adapters) {
					adapter.dispose?.();
				}
				const rebuilt = await buildGeneration({...buildOptions, config: clean, database: cleanDatabase});

				expect(revised.generationId).toBe(initial.generationId);
				expect(revised.revision).toBe(initial.revision + 1);
				expect(revised.fileCount).toBe(initial.fileCount - 1);
				expect(revised.persistence?.digestChangedPathCount).toBe(3);
				expect(revised.persistence?.writtenRowCount ?? Infinity).toBeLessThan((rebuilt.persistence?.writtenRowCount ?? 0) / 2);
				expect(revised.persistence?.deletedRowCount ?? Infinity).toBeLessThan((rebuilt.persistence?.writtenRowCount ?? 0) / 2);
				expect(snapshotFacts(config)).toStrictEqual(snapshotFacts(clean));
				database.verifyIntegrity();
			} finally {
				cleanDatabase.close();
				database.close();
			}
		} finally {
			cleanup();
		}
	});
});
