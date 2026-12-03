import {type DatabaseSync} from 'node:sqlite';
import {
	adapterIdOf,
	type GenerationFactsInputType,
	type GenerationFactCountsType,
	type GenerationFactWriteModeType,
	type GenerationFactWriteType,
} from './databaseFactTypes.ts';
import {syncGenerationFiles, syncProjectContexts} from './databaseFactFiles.ts';
import {
	createDigestAccumulator,
	GLOBAL_TABLES,
	PATH_TABLES,
	type CellType,
	type DigestAccumulatorType,
	type RowVisitorType,
	type TableWriteType,
} from './databaseFactRows.ts';
import {deleteObsoleteFactParents, deleteRewrittenFacts, stageFactRevision} from './databaseFactRevision.ts';
import {scopeAdapterFacts} from './factIdentity.ts';
import {asNumber, asString, totalChanges} from './databaseRows.ts';
import {transaction} from './databaseTransaction.ts';
import {countsOfInput, validateGenerationFactCounts, validateGenerationSemantics} from './databaseFactValidation.ts';
import {runSqliteOperation} from './sqliteFailure.ts';

export {syncGenerationFiles, syncProjectContexts} from './databaseFactFiles.ts';

export type {GenerationFactCountsType, GenerationFactWriteModeType, GenerationFactWriteType, GenerationFactsInputType} from './databaseFactTypes.ts';

type CancellationCheckType = (() => void) | undefined;
type WriteMeasurementsType = {selectedRows: number; writtenRows: number; deletedRows: number; factDeletionMs: number};

const assertState = (writer: DatabaseSync, generationId: string, mode: GenerationFactWriteModeType): void => {
	const row = writer.prepare('select state from generation where id = ?').get(generationId);
	const expected = mode === 'insert' ? 'building' : 'published';

	if (row === undefined || asString(row, 'state') !== expected) {
		throw new Error(`Generation facts may only be ${mode === 'insert' ? 'persisted while building' : 'revised while published'}`);
	}
};

const countOf = (reader: DatabaseSync, sql: string, ...parameters: readonly (string | number)[]): number => {
	const row = reader.prepare(sql).get(...parameters);

	if (row === undefined) {
		throw new Error('Expected one aggregate row');
	}

	return asNumber(row, 'total');
};

const insertRow = (statement: ReturnType<DatabaseSync['prepare']>, table: string, ownerPath: string, values: readonly CellType[]): number => {
	try {
		return Number(statement.run(...values).changes);
	} catch (error) {
		throw new Error(`${table} insert failed for ${ownerPath}: ${error instanceof Error ? error.message : String(error)}`, {cause: error});
	}
};

const batchedCancellationCheck = (checkCancellation: CancellationCheckType): (() => void) => {
	let remaining = 0;

	return (): void => {
		if (remaining === 0) {
			checkCancellation?.();
			remaining = 255;
			return;
		}

		remaining -= 1;
	};
};

const writeTable = (
	writer: DatabaseSync,
	input: GenerationFactsInputType,
	table: TableWriteType,
	writeState: Readonly<{
		selected: ReadonlySet<string> | null;
		digests: DigestAccumulatorType | null;
		cascadePaths: Set<string>;
		measurements: WriteMeasurementsType;
		checkCancellation: CancellationCheckType;
	}>,
): void => {
	const {selected, digests, cascadePaths, measurements, checkCancellation} = writeState;
	checkCancellation?.();
	table.before?.(writer);
	const statement = writer.prepare(selected === null ? table.insertSql : (table.reviseSql ?? table.insertSql));
	const checkpoint = batchedCancellationCheck(checkCancellation);
	const write: RowVisitorType = (ownerPath, values, cascadePath): void => {
		checkpoint();
		if (selected !== null && !selected.has(ownerPath)) {
			if (cascadePath === undefined || !selected.has(cascadePath)) {
				return;
			}

			cascadePaths.add(ownerPath);
		}

		digests?.add(ownerPath, table.table, values);
		measurements.selectedRows += 1;
		const changes = insertRow(statement, table.table, ownerPath, values);
		// Rows staged in TEMP are counted only when published to the main database.
		measurements.writtenRows += table.before === undefined ? changes : 0;
	};
	table.each(input, write);
	measurements.writtenRows += table.after?.(writer, input, selected, checkCancellation) ?? 0;
};

const writeDigests = (
	input: Readonly<{
		writer: DatabaseSync;
		generationId: string;
		adapterId: string;
		digests: ReadonlyMap<string, string>;
		measurements: WriteMeasurementsType;
		checkCancellation?: () => void;
	}>,
): void => {
	const statement = input.writer.prepare(
		`insert into generation_file_digest (file_key, adapter_id, digest)
		 select f.file_key, ?, ? from file f
		 join generation g on g.generation_key = f.generation_key
		 where g.id = ? and f.path = ?
		 on conflict(file_key) do update set adapter_id = excluded.adapter_id, digest = excluded.digest`,
	);

	for (const [path, digest] of input.digests) {
		input.checkCancellation?.();
		input.measurements.selectedRows += 1;
		input.measurements.writtenRows += insertRow(statement, 'generation_file_digest', path, [input.adapterId, digest, input.generationId, path]);
	}
};

const measureDeletes = (writer: DatabaseSync, measurements: WriteMeasurementsType, action: () => void): void => {
	const startedAt = performance.now();
	const before = totalChanges(writer);
	runSqliteOperation('delete-facts', action);
	measurements.deletedRows += totalChanges(writer) - before;
	measurements.factDeletionMs += performance.now() - startedAt;
};

const deleteGlobalRows = (writer: DatabaseSync, input: GenerationFactsInputType, checkCancellation: CancellationCheckType): void => {
	for (const table of GLOBAL_TABLES) {
		checkCancellation?.();
		writer
			.prepare(`delete from ${table.table} where generation_key = (select generation_key from generation where id = ?) and adapter_id = ?`)
			.run(input.generationId, adapterIdOf(input));
	}
};

/**
 * Writes one complete generation fact set, or only the changed path groups.
 *
 * A revision keeps file and symbol identities, replaces changed path groups,
 * and repairs only the origin rows affected by cross-path binding cascades.
 * An insert starts from an empty building generation.
 *
 * @param writer - Writer connection inside an open transaction.
 * @param rawInput - Files, finalized facts, dependencies, diagnostics, and hashes.
 * @param mode - Building-generation insert or published-generation revision.
 * @param checkCancellation - Optional cooperative cancellation checkpoint.
 * @returns Persisted row counts, changed paths, and the number of written rows.
 * @throws {@link Error} When the generation state does not match the mode.
 */
export const writeGenerationFacts = (
	writer: DatabaseSync,
	rawInput: GenerationFactsInputType,
	mode: GenerationFactWriteModeType,
	checkCancellation?: () => void,
): GenerationFactWriteType => {
	checkCancellation?.();
	const startedAt = performance.now();
	const {input, revision} = runSqliteOperation('select-fact-rewrites', () => {
		const scoped = scopeAdapterFacts(rawInput);
		assertState(writer, scoped.generationId, mode);
		return {input: scoped, revision: mode === 'revise' ? stageFactRevision(writer, scoped, batchedCancellationCheck(checkCancellation)) : null};
	});
	const rewriteSelectionMs = performance.now() - startedAt;
	const measurements: WriteMeasurementsType = {selectedRows: 0, writtenRows: 0, deletedRows: 0, factDeletionMs: 0};
	const cascadePaths = new Set<string>();
	const digests = mode === 'insert' ? createDigestAccumulator(input.files.map((file) => file.path)) : null;

	if (revision !== null) {
		measureDeletes(writer, measurements, () => {
			deleteRewrittenFacts(writer, input);
			deleteGlobalRows(writer, input, checkCancellation);
		});
	}

	runSqliteOperation('insert-facts', () => {
		const options = {
			generationId: input.generationId,
			adapterId: adapterIdOf(input),
			...(checkCancellation === undefined ? {} : {checkCancellation}),
		};
		measurements.selectedRows += input.files.length + input.projects.length;
		measurements.writtenRows += syncGenerationFiles({writer, files: input.files, preserveMissing: revision !== null, ...options});
		const contextWrite = syncProjectContexts(writer, {projects: input.projects, ...options});
		measurements.writtenRows += contextWrite.writtenRows;
		measurements.deletedRows += contextWrite.deletedRows;
		measurements.factDeletionMs += contextWrite.factDeletionMs;
		const writeState = {selected: revision?.changedPaths ?? null, digests, cascadePaths, measurements, checkCancellation};
		for (const table of PATH_TABLES) {
			writeTable(writer, input, table, writeState);

			if (table.table === 'symbol' && revision !== null) {
				measureDeletes(writer, measurements, () => {
					deleteObsoleteFactParents(writer, input.generationId);
				});
			}
		}
		for (const table of GLOBAL_TABLES) {
			writeTable(writer, input, table, {...writeState, selected: null, digests: null});
		}
		writeDigests({writer, digests: revision?.digests ?? digests?.digests() ?? new Map(), measurements, ...options});
		checkCancellation?.();
		writer.prepare('update generation set source_hash = ? where id = ?').run(input.sourceHash, input.generationId);
	});

	const digestPaths = revision?.changedPaths ?? new Set(input.files.map((file) => file.path));
	return {
		counts: countsOfInput(input),
		changedPaths: [...digestPaths, ...cascadePaths].sort(),
		digestChangedPathCount: digestPaths.size,
		cascadeAddedPathCount: cascadePaths.size,
		rewriteSelectionMs,
		factInsertionMs: performance.now() - startedAt - rewriteSelectionMs - measurements.factDeletionMs,
		...measurements,
	};
};

const applyInsideTransaction = (writer: DatabaseSync, input: GenerationFactsInputType): GenerationFactWriteType => {
	const outcome: {value: GenerationFactWriteType | null} = {value: null};

	transaction(writer, () => {
		outcome.value = writeGenerationFacts(writer, input, 'insert');
	});

	if (outcome.value === null) {
		throw new Error('Generation fact write did not complete');
	}

	return outcome.value;
};

/**
 * Persists one complete finalized fact set for a building generation.
 *
 * All generation rows are written in one transaction. Validation runs after the
 * transaction commits and still before publication, so a failed candidate is
 * isolated from the published generation.
 *
 * @param writer - Writer connection.
 * @param reader - Reader connection.
 * @param input - Files, finalized facts, dependencies, diagnostics, and hashes.
 * @returns Persisted row counts.
 * @throws {@link Error} When the generation is not building or validation fails.
 */
export const insertGenerationFacts = (writer: DatabaseSync, reader: DatabaseSync, input: GenerationFactsInputType): GenerationFactCountsType => {
	const write = applyInsideTransaction(writer, input);

	validateGenerationFactCounts(reader, input);
	validateGenerationSemantics(reader, input);
	return write.counts;
};

/**
 * Reads the persisted row count of one generation-owned table.
 *
 * @param reader - Reader connection.
 * @param generationId - Candidate or published generation.
 * @param table - Fixed table name owned by the generation.
 * @returns Row count for that generation.
 */
export const countGenerationRows = (reader: DatabaseSync, generationId: string, table: string): number => {
	const relationship = {
		dependency_binding: 'join dependency_edge owner on owner.edge_key = row.edge_key',
		surface_binding_origin: 'join symbol_name owner on owner.symbol_name_key = row.symbol_name_key',
		symbol_name_context: 'join symbol_name owner on owner.symbol_name_key = row.symbol_name_key',
		symbol_name_site: 'join symbol_name owner on owner.symbol_name_key = row.symbol_name_key',
	}[table];
	const owner = relationship === undefined ? 'row' : 'owner';

	return countOf(
		reader,
		`select count(*) as total from ${table} row
		 ${relationship ?? ''}
		 join generation g on g.generation_key = ${owner}.generation_key
		 where g.id = ?`,
		generationId,
	);
};
