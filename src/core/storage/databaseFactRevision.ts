import {type DatabaseSync} from 'node:sqlite';

import {createDigestAccumulator, PATH_TABLES} from './databaseFactRows.ts';
import {adapterIdOf, type GenerationFactsInputType} from './databaseFactTypes.ts';
import {asNumber, asString} from './databaseRows.ts';

type FactRevisionType = Readonly<{
	changedPaths: ReadonlySet<string>;
	digests: ReadonlyMap<string, string>;
}>;

/**
 * Selects changed logical path groups and records their old file keys before any symbol moves.
 * @param writer - Writer inside the publication transaction.
 * @param input - New adapter facts.
 * @param checkCancellation - Cooperative cancellation checkpoint.
 * @returns Changed paths, including removals, and digests for surviving changed paths.
 */
export const stageFactRevision = (writer: DatabaseSync, input: GenerationFactsInputType, checkCancellation: () => void): FactRevisionType => {
	const accumulator = createDigestAccumulator(input.files.map((file) => file.path));

	for (const table of PATH_TABLES) {
		checkCancellation();
		table.each(input, (ownerPath, values) => {
			checkCancellation();
			accumulator.add(ownerPath, table.table, values);
		});
	}

	const next = accumulator.digests();
	const previous = new Map(
		writer
			.prepare(
				`select f.path, f.file_key, d.digest from file f
			 join generation g on g.generation_key = f.generation_key
			 left join generation_file_digest d on d.file_key = f.file_key
			 where g.id = ? and f.adapter_id = ?`,
			)
			.all(input.generationId, adapterIdOf(input))
			.map((row) => [asString(row, 'path'), row]),
	);
	const changedPaths = new Set<string>();
	const digests = new Map<string, string>();

	writer.exec(`
		create temp table fact_rewrite_file (file_key integer primary key, removed integer not null);
		create temp table fact_rewrite_symbol (id text primary key) without rowid;
	`);
	const stageFile = writer.prepare('insert into temp.fact_rewrite_file values (?, ?)');

	for (const [path, digest] of next) {
		checkCancellation();
		const old = previous.get(path);

		if (old?.['digest'] !== digest) {
			changedPaths.add(path);
			digests.set(path, digest);
			if (old !== undefined) {
				stageFile.run(asNumber(old, 'file_key'), 0);
			}
		}
	}

	for (const [path, old] of previous) {
		checkCancellation();
		if (!next.has(path)) {
			changedPaths.add(path);
			stageFile.run(asNumber(old, 'file_key'), 1);
		}
	}

	const stageSymbol = writer.prepare('insert into temp.fact_rewrite_symbol values (?)');
	for (const symbol of input.facts.symbols) {
		if (changedPaths.has(symbol.path)) {
			checkCancellation();
			stageSymbol.run(symbol.id);
		}
	}

	return {changedPaths, digests};
};

/**
 * Clears replaceable groups while their old file and symbol ownership is still available.
 * @param writer - Writer with staged path groups.
 * @param input - Adapter facts identifying the generation.
 */
export const deleteRewrittenFacts = (writer: DatabaseSync, input: GenerationFactsInputType): void => {
	const generation = '(select generation_key from generation where id = ?)';
	const files = '(select file_key from temp.fact_rewrite_file)';
	const symbols = `(select symbol_key from symbol where generation_key = ${generation} and file_key in ${files})`;

	// Child rows of these groups cascade. In particular, changing a binding
	// removes any origins that name it as their root, regardless of owner path.
	for (const sql of [
		`delete from occurrence where generation_key = ${generation} and file_key in ${files}`,
		`delete from dependency_edge where generation_key = ${generation} and source_file_key in ${files}`,
		`delete from symbol_context where symbol_key in ${symbols}`,
		`delete from symbol_name where symbol_key in ${symbols}`,
	]) {
		writer.prepare(sql).run(input.generationId);
	}
};

/**
 * Removes vanished identities after surviving symbols have moved and resolved their parents.
 * @param writer - Writer with staged replacement identities.
 * @param generationId - Generation being revised.
 */
export const deleteObsoleteFactParents = (writer: DatabaseSync, generationId: string): void => {
	writer
		.prepare(
			`delete from symbol where generation_key = (select generation_key from generation where id = ?)
		 and file_key in (select file_key from temp.fact_rewrite_file)
		 and id not in (select id from temp.fact_rewrite_symbol)`,
		)
		.run(generationId);
	writer.exec('delete from file where file_key in (select file_key from temp.fact_rewrite_file where removed = 1)');
	writer.exec('drop table temp.fact_rewrite_symbol; drop table temp.fact_rewrite_file');
};
