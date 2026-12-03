import {type DatabaseSync} from 'node:sqlite';
import {type ScanProjectResultType, type SourceFileType} from '../model.ts';
import {asString, totalChanges} from './databaseRows.ts';
import {runSqliteOperation} from './sqliteFailure.ts';

const FILE_INSERT_SQL = `insert into file (generation_key, adapter_id, path, sha256, content_sha256, line_count)
	 select generation_key, ?, ?, ?, (select sha256 from content where sha256 = ?), ?
	 from generation where id = ?`;

/**
 * Inserts or refreshes every file row of one adapter within a generation.
 *
 * File identity is version metadata, not a fact group: a revision refreshes it
 * without invalidating the persisted facts of the same path. Only rows owned by
 * the adapter are removed, so one adapter's manifest cannot delete another's.
 *
 * @param input - Writer, generation, adapter, files, and cancellation checkpoint.
 * @returns Number of file rows inserted or updated.
 */
export const syncGenerationFiles = (
	input: Readonly<{
		writer: DatabaseSync;
		generationId: string;
		files: readonly SourceFileType[];
		adapterId: string;
		checkCancellation?: () => void;
		/** A fact revision removes vanished files after surviving symbols can move. */
		preserveMissing?: boolean;
	}>,
): number => {
	const {writer, generationId, files, adapterId, checkCancellation, preserveMissing = false} = input;
	checkCancellation?.();
	const existing = new Set(
		writer
			.prepare(
				`select f.path from file f
				 join generation g on g.generation_key = f.generation_key
				 where g.id = ? and f.adapter_id = ?`,
			)
			.all(generationId, adapterId)
			.map((row) => asString(row, 'path')),
	);
	const insert = writer.prepare(FILE_INSERT_SQL);
	const update = writer.prepare(
		`update file set sha256 = ?, content_sha256 = (select sha256 from content where sha256 = ?), line_count = ?
		 where generation_key = (select generation_key from generation where id = ?) and path = ?
		 and (sha256 is not ? or content_sha256 is not (select sha256 from content where sha256 = ?) or line_count is not ?)`,
	);
	const remove = writer.prepare(
		`delete from file
		 where generation_key = (select generation_key from generation where id = ?) and adapter_id = ? and path = ?`,
	);
	const current = new Set<string>();
	let written = 0;

	for (const file of files) {
		checkCancellation?.();
		current.add(file.path);

		try {
			const result = existing.has(file.path)
				? update.run(file.sha256, file.sha256, file.lineCount, generationId, file.path, file.sha256, file.sha256, file.lineCount)
				: insert.run(adapterId, file.path, file.sha256, file.sha256, file.lineCount, generationId);
			written += Number(result.changes);
		} catch (error) {
			throw new Error(`file row insert failed for ${file.path}: ${error instanceof Error ? error.message : String(error)}`, {cause: error});
		}
	}

	if (!preserveMissing) {
		for (const path of existing) {
			checkCancellation?.();
			if (!current.has(path)) {
				remove.run(generationId, adapterId, path);
			}
		}
	}

	return written;
};

/**
 * Inserts or refreshes the project contexts owned by one adapter.
 *
 * @param writer - Writer connection inside an open transaction.
 * @param input - Generation, adapter, and project contexts.
 * @returns Context writes, delete-side row changes, and deletion time.
 */
export const syncProjectContexts = (
	writer: DatabaseSync,
	input: Readonly<{
		generationId: string;
		adapterId: string;
		projects: readonly ScanProjectResultType[];
		checkCancellation?: () => void;
	}>,
): Readonly<{writtenRows: number; deletedRows: number; factDeletionMs: number}> => {
	input.checkCancellation?.();
	const statement = writer.prepare(
		`insert into project_context (generation_key, adapter_id, name, project_file, config_hash)
		 select generation_key, ?, ?, ?, ? from generation where id = ?
		 on conflict(generation_key, adapter_id, name) do update set project_file = excluded.project_file, config_hash = excluded.config_hash
		 where project_context.project_file is not excluded.project_file or project_context.config_hash is not excluded.config_hash`,
	);
	const remove = writer.prepare(
		`delete from project_context
		 where generation_key = (select generation_key from generation where id = ?) and adapter_id = ? and name = ?`,
	);
	const existing = new Set(
		writer
			.prepare(
				`select c.name from project_context c
				 join generation g on g.generation_key = c.generation_key
				 where g.id = ? and c.adapter_id = ?`,
			)
			.all(input.generationId, input.adapterId)
			.map((row) => asString(row, 'name')),
	);
	const current = new Set<string>();
	let written = 0;

	for (const project of input.projects) {
		input.checkCancellation?.();
		current.add(project.name);
		written += Number(statement.run(input.adapterId, project.name, project.projectFile, project.configHash, input.generationId).changes);
	}

	const removed = [...existing].filter((name) => !current.has(name));
	const deletionStartedAt = performance.now();
	const before = totalChanges(writer);
	runSqliteOperation('delete-facts', () => {
		for (const name of removed) {
			input.checkCancellation?.();
			remove.run(input.generationId, input.adapterId, name);
		}
	});

	return {writtenRows: written, deletedRows: totalChanges(writer) - before, factDeletionMs: performance.now() - deletionStartedAt};
};
