import {mkdirSync, rmSync, writeFileSync} from 'node:fs';
import path from 'node:path';

import {buildOracleFacts, oracleExtractor, scanOracleFacts} from '@codeindex/adapter-oracle/index';
import {ORACLE_DIAGNOSTIC} from '@codeindex/adapter-oracle/internals';
import {describe, expect, it} from 'vitest';

import {routeWatchEvent} from '../src/core/freshness/workspaceWatcher.ts';
import {buildGeneration} from '../src/core/generation/buildGeneration.ts';
import {createCodeIndex, type CodeIndex} from '../src/core/generation/codeIndex.ts';
import {IndexDatabase} from '../src/core/storage/database.ts';
import {testAdaptersFor} from './helpers/adapters.ts';
import {createFixtureConfig, silentLogger} from './helpers/fixture.ts';

const OBJECT_ROOT = 'create type model."Payload" as object (value number) not final;\n/\n';
const CHILD = 'create or replace type model.child_t /* spec */ force under "Payload" (extra number) not final;\n/\n';
const LEAF = 'create type model.leaf_t under child_t (other number);\n/\n';
const API = `create package model.overloads as
	procedure put(p_value "Payload");
	procedure put(p_value sys.json_element_t);
	procedure tied(p_value child_t);
	procedure tied(p_value "Payload");
end overloads;
/`;
const CALLER = `create procedure model.run_calls is
	l_authored leaf_t;
	l_native json_array_t;
begin
	model.overloads.put(l_authored);
	model.overloads.put(l_native);
	model.overloads.tied(l_authored);
end run_calls;
/`;

const workspaceOf = (objectTypeSpecs: readonly string[] = ['types/**/*.tps']): ReturnType<typeof createFixtureConfig> => {
	const workspace = createFixtureConfig('oracle-project', [{name: 'app', project: 'oracle-index.json'}], 'oracle');
	const {rootDir, projectFilePath} = workspace.config;

	mkdirSync(path.join(rootDir, 'types', 'generated'), {recursive: true});
	writeFileSync(
		projectFilePath,
		JSON.stringify({
			schemaVersion: 1,
			dialect: '19c',
			defaultSchema: 'APP',
			include: ['api.pks', 'caller.prc'],
			objectTypeSpecs,
			exclude: ['**/generated/**'],
		}),
	);
	writeFileSync(path.join(rootDir, 'api.pks'), API);
	writeFileSync(path.join(rootDir, 'caller.prc'), CALLER);
	writeFileSync(path.join(rootDir, 'types/root.tps'), OBJECT_ROOT);
	writeFileSync(path.join(rootDir, 'types/child.tps'), CHILD);
	writeFileSync(path.join(rootDir, 'types/leaf.tps'), LEAF);
	writeFileSync(path.join(rootDir, 'types/generated/child.tps'), CHILD);

	return workspace;
};

const callTargetsOf = (facts: ReturnType<typeof buildOracleFacts>): readonly (readonly [number, number | undefined])[] =>
	facts.occurrences
		.filter((occurrence) => occurrence.path === 'caller.prc' && occurrence.usage === 1)
		.map((occurrence) => [occurrence.startLine, facts.symbols.find((symbol) => symbol.id === occurrence.symbolId)?.startLine]);

const publishedCallsOf = (index: CodeIndex): readonly (readonly [number, number])[] =>
	index
		.getOutline({path: 'api.pks', limit: 20})
		.items.flatMap((symbol) =>
			index
				.findReferences({symbolId: symbol.id, limit: 20})
				.items.filter((reference) => reference.path === 'caller.prc' && reference.usage === 1)
				.map((reference) => [reference.startLine, symbol.startLine] as const),
		)
		.sort(([left], [right]) => left - right);

describe('conservative Oracle object type matching', () => {
	it.each([
		['reference to a subtype', CALLER.replace('l_authored leaf_t', 'l_authored REF leaf_t'), API, 5],
		['partial expression', CALLER.replace('put(l_authored)', 'put(l_authored + 1)'), API, 5],
		['local namesake', CALLER.replace('l_authored leaf_t', 'type leaf_t is record (value number);\n\tl_authored leaf_t'), API, 6],
		[
			'unknown surviving parameter',
			CALLER,
			API.replace('tied(p_value child_t)', 'tied(p_value missing_t)').replace('tied(p_value "Payload")', 'tied(p_value unrelated_t)'),
			7,
		],
	])('does not infer an object match for %s', (_scenario, caller, api, ambiguousLine) => {
		const {config, cleanup} = workspaceOf();

		try {
			writeFileSync(path.join(config.rootDir, 'api.pks'), api);
			writeFileSync(path.join(config.rootDir, 'caller.prc'), caller);
			writeFileSync(path.join(config.rootDir, 'types/unrelated.tps'), 'create type model.unrelated_t is object (value number);');
			const facts = buildOracleFacts(config, scanOracleFacts(config));

			expect(facts.diagnostics).toContainEqual(expect.objectContaining({code: ORACLE_DIAGNOSTIC.ambiguousOverload, startLine: ambiguousLine}));
			expect(callTargetsOf(facts).some(([line]) => line === ambiguousLine)).toBe(false);
		} finally {
			cleanup();
		}
	});

	it('selects the VARCHAR2 overload for a record field named REF', () => {
		const {config, cleanup} = workspaceOf();

		try {
			writeFileSync(
				path.join(config.rootDir, 'api.pks'),
				`create package model.overloads as
	procedure put(p_value "Payload");
	procedure put(p_value varchar2);
end overloads;
/`,
			);
			writeFileSync(
				path.join(config.rootDir, 'caller.prc'),
				`create procedure model.run_calls is
	type item_rec is record (Ref VARCHAR2(20), value REF leaf_t);
	l_item item_rec;
begin
	model.overloads.put(l_item.Ref);
	model.overloads.put(l_item.value);
end run_calls;
/`,
			);

			const facts = buildOracleFacts(config, scanOracleFacts(config));
			expect(callTargetsOf(facts)).toStrictEqual([[5, 3]]);
			expect(facts.diagnostics.filter(({code}) => code === ORACLE_DIAGNOSTIC.ambiguousOverload).map(({startLine}) => startLine)).toStrictEqual([6]);
		} finally {
			cleanup();
		}
	});
});

describe('Oracle authored object type overloads', () => {
	it('selects the exact authored and native targets, with no type symbols and no tie-break', () => {
		const {config, cleanup} = workspaceOf();

		try {
			// A namesake in the default schema cannot affect the schema-qualified caller.
			writeFileSync(path.join(config.rootDir, 'types/namesake.tps'), 'create type app.leaf_t as object (value number);');
			const scan = scanOracleFacts(config);
			const facts = buildOracleFacts(config, scan);

			expect(scan.files.map(({path: file}) => file)).toStrictEqual([
				'api.pks',
				'caller.prc',
				'types/child.tps',
				'types/leaf.tps',
				'types/namesake.tps',
				'types/root.tps',
			]);
			expect(facts.symbols.every((symbol) => !symbol.path.startsWith('types/'))).toBe(true);
			expect(callTargetsOf(facts)).toStrictEqual([
				[5, 2],
				[6, 3],
			]);
			expect(facts.diagnostics.filter(({code}) => code === ORACLE_DIAGNOSTIC.ambiguousOverload).map(({startLine}) => startLine)).toStrictEqual([7]);
		} finally {
			cleanup();
		}
	});

	it('keeps the previous behavior when the manifest does not opt in', () => {
		const {config, cleanup} = workspaceOf([]);

		try {
			const scan = scanOracleFacts(config);
			expect(scan.files.map(({path: file}) => file)).toStrictEqual(['api.pks', 'caller.prc']);
			expect(callTargetsOf(buildOracleFacts(config, scan))).toStrictEqual([[6, 3]]);
		} finally {
			cleanup();
		}
	});

	it.each([
		['unknown parent', 'create type model.child_t under missing_t (value number) not final;'],
		['qualified namesake', 'create type model.child_t under other."Payload" (value number) not final;'],
		['cycle', 'create type model.child_t under "Payload" (value number) not final;\n/\n'],
		['unsupported parent', 'create type model.child_t as table of number;'],
		['malformed spec', 'create type model.child_t under "Payload" as object (value number) not final;'],
		['duplicate spec', CHILD],
	])('leaves the authored call unresolved with %s', (scenario, source) => {
		const {config, cleanup} = workspaceOf();

		try {
			writeFileSync(path.join(config.rootDir, scenario === 'duplicate spec' ? 'types/duplicate.tps' : 'types/child.tps'), source);
			if (scenario === 'cycle') {
				writeFileSync(path.join(config.rootDir, 'types/root.tps'), 'create type model."Payload" under child_t (value number) not final;');
			}

			const facts = buildOracleFacts(config, scanOracleFacts(config));
			expect(callTargetsOf(facts).some(([line]) => line === 5)).toBe(false);
			expect(facts.diagnostics).toContainEqual(expect.objectContaining({code: ORACLE_DIAGNOSTIC.ambiguousOverload, startLine: 5}));
		} finally {
			cleanup();
		}
	});

	it('watches new evidence and republishes references after only the type spec changes', async () => {
		const {config, cleanup} = workspaceOf();
		const adapters = testAdaptersFor(config);
		const database = IndexDatabase.open(config.databasePath, {
			rootDir: config.rootDir,
			projectFilePath: config.projectFilePath,
			projectId: config.projectId,
			extractorId: config.extractorId,
		});
		const index = createCodeIndex(config, database, silentLogger, {watch: false, adapters: adapters.adapters});

		try {
			const plan = oracleExtractor.createWatchPlan(config, null);
			expect(routeWatchEvent([plan], 'add', 'types/new.tps')?.adapterIds).toStrictEqual(['oracle']);
			expect(routeWatchEvent([plan], 'add', 'types/generated/new.tps')).toBeNull();
			expect(routeWatchEvent([plan], 'change', 'types/child.tps')?.paths).toStrictEqual(['types/child.tps']);

			const first = await buildGeneration({config, database, logger: silentLogger, adapters});
			expect(publishedCallsOf(index)).toStrictEqual([
				[5, 2],
				[6, 3],
			]);

			const childPath = path.join(config.rootDir, 'types/child.tps');
			const beforeEdit = scanOracleFacts(config);
			writeFileSync(childPath, 'create type model.child_t as object (extra number) not final;');
			expect(() => buildOracleFacts(config, beforeEdit)).toThrow('Object type specification changed during index build: types/child.tps');
			const second = await buildGeneration({config, database, logger: silentLogger, adapters});
			expect(second.outcome).toBe('published');
			expect(second.revision).toBeGreaterThan(first.revision);
			expect(publishedCallsOf(index)).toStrictEqual([
				[6, 3],
				[7, 4],
			]);

			rmSync(childPath);
			const third = await buildGeneration({config, database, logger: silentLogger, adapters});
			expect(third.outcome).toBe('published');
			expect(publishedCallsOf(index)).toStrictEqual([[6, 3]]);
		} finally {
			await index.close();
			cleanup();
		}
	});
});
