import {type DatabaseSync} from 'node:sqlite';
import {readPublishedGeneration} from './databaseRead.ts';

/**
 * Runs one read against a single WAL snapshot.
 *
 * A revision commits atomically, but a multi-statement query that reads the
 * reader connection without a transaction could observe rows from two
 * revisions. Starting one deferred read transaction pins every statement in
 * the action to the same snapshot.
 *
 * @param reader - Reader connection.
 * @param writer - Writer connection; identical to the reader for `:memory:`.
 * @param action - Read-only work over the reader connection.
 * @returns The action's value.
 * @throws {Error} Whatever the action throws; the snapshot is rolled back.
 */
export const readSnapshot = <ValueType>(reader: DatabaseSync, writer: DatabaseSync | null, action: () => ValueType): ValueType => {
	if (writer !== null && reader === writer) {
		return action();
	}

	reader.exec('begin');

	try {
		const value = action();
		reader.exec('commit');
		return value;
	} catch (error) {
		reader.exec('rollback');
		throw error;
	}
};

/** Owns the reader connection used by pinned index queries. */
export class IndexReader {
	#connection: DatabaseSync;
	#reopen: (() => DatabaseSync) | null;

	public constructor(connection: DatabaseSync, reopen: (() => DatabaseSync) | null = null) {
		this.#connection = connection;
		this.#reopen = reopen;
	}

	public get connection(): DatabaseSync {
		return this.#connection;
	}

	/**
	 * Runs a query in a pinned snapshot, refreshing a reader opened before the first publication.
	 * @param writer - Identical to the reader for `:memory:`.
	 * @param action - Read-only work over the current reader connection.
	 * @returns The action's value.
	 */
	public snapshot<ValueType>(writer: DatabaseSync | null, action: () => ValueType): ValueType {
		if (this.#reopen === null) {
			return readSnapshot(this.#connection, writer, action);
		}

		// Check and serve empty reads in the same snapshot so publication cannot slip between them.
		const result = readSnapshot(this.#connection, writer, () => (readPublishedGeneration(this.#connection) === null ? {value: action()} : null));
		if (result !== null) {
			return result.value;
		}

		// A reader opened before publication can still plan with its cached, empty statistics.
		const previous = this.#connection;
		this.#connection = this.#reopen();
		this.#reopen = null;
		previous.close();
		return readSnapshot(this.#connection, writer, action);
	}
}
