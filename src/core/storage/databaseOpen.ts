import {existsSync, mkdirSync, renameSync, rmSync} from 'node:fs';
import path from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {debugFor} from '../logging/debug.ts';
import {pruneDeadArtifacts} from './databaseContent.ts';
import {ensureIdentity, ensureMetadata, type DatabaseOpenContextType} from './databaseIdentity.ts';
import {verifyDatabaseIntegrity, verifyDatabaseQuickCheck} from './databaseIntegrity.ts';
import {readPublishedGeneration} from './databaseRead.ts';
import {asString} from './databaseRows.ts';
import {IndexReader, readSnapshot} from './databaseSnapshot.ts';
import {ensureStatistics} from './databaseStatistics.ts';
import {applyWalPolicy, checkpointWal} from './databaseWal.ts';
import {registerProcessOwner, type ProcessOwnerType} from './processOwnership.ts';
import {pruneSchemaBackups} from './schemaBackup.ts';
import {SCHEMA_SQL, SCHEMA_VERSION} from './schema.ts';
import {runSqliteOperation, sqliteFailureOf} from './sqliteFailure.ts';
import {assertWorkspaceBinding} from './workspaceBinding.ts';

const debug = debugFor('database');

const SQLITE_BUSY = 5;
const SQLITE_LOCKED = 6;
const SQLITE_IOERR = 10;
const SQLITE_FULL = 13;
const SQLITE_CANTOPEN = 14;

/**
 * Reports whether a failure to read the schema version concerns access, not content.
 *
 * A database that is busy, locked, unreadable, or on a failing volume carries no
 * information about its schema. Treating such a failure as an incompatible schema
 * would move a valid index aside and force a needless rebuild. Only content
 * failures — an empty file, a foreign file, or a corrupt page — are incompatible.
 *
 * @param error - Value thrown while reading the metadata table.
 * @returns True when the failure must propagate instead of triggering a rebuild.
 */
const isAccessFailure = (error: unknown): boolean => {
	const code = (sqliteFailureOf(error).sqliteCode ?? 0) & 255;
	return code === SQLITE_BUSY || code === SQLITE_LOCKED || code === SQLITE_IOERR || code === SQLITE_FULL || code === SQLITE_CANTOPEN;
};

const existingSchemaVersion = (databasePath: string): string | null => {
	let database: DatabaseSync | undefined;

	try {
		database = new DatabaseSync(databasePath, {readOnly: true});
		const row = database.prepare("select value from metadata where key = 'schema_version'").get();
		return row === undefined ? null : asString(row, 'value');
	} catch (error) {
		if (isAccessFailure(error)) {
			throw error;
		}

		return null;
	} finally {
		database?.close();
	}
};

const existingDatabasePassesQuickCheck = (databasePath: string): boolean => {
	let database: DatabaseSync | undefined;

	try {
		database = new DatabaseSync(databasePath, {readOnly: true});
		verifyDatabaseQuickCheck(database);
		return true;
	} catch (error) {
		if (isAccessFailure(error)) {
			throw error;
		}

		return false;
	} finally {
		database?.close();
	}
};

/**
 * Returns SQLite's chosen access path for one statement.
 *
 * @param reader - Reader connection.
 * @param sql - Statement to explain.
 * @param parameters - Bound parameters.
 * @returns The flattened query-plan detail rows.
 */
export const explainQueryPlan = (reader: DatabaseSync, sql: string, parameters: readonly (string | number)[] = []): readonly string[] =>
	reader
		.prepare(`explain query plan ${sql}`)
		.all(...parameters)
		.map((row) => asString(row, 'detail'));

/**
 * Moves an incompatible derived database aside before a clean rebuild.
 *
 * @param databasePath - Existing SQLite file.
 * @param version - Detected schema version, when readable.
 * @returns The backup path.
 */
const backupIncompatibleDatabase = (databasePath: string, version: string | null): string => {
	const backupPath = `${databasePath}.schema-${version ?? 'unknown'}.bak`;

	rmSync(backupPath, {force: true});
	renameSync(databasePath, backupPath);
	rmSync(`${databasePath}-wal`, {force: true});
	rmSync(`${databasePath}-shm`, {force: true});
	debug('incompatible schema backed up', {databasePath, backupPath, version});
	return backupPath;
};

/**
 * Recreates a database whose recorded schema version is not current.
 *
 * @param databasePath - SQLite file path.
 * @param expectedVersion - Required schema version.
 * @returns The recovery file created for an incompatible database, if any.
 */
const recreateIfIncompatible = (databasePath: string, expectedVersion: string): string | null => {
	if (databasePath === ':memory:' || !existsSync(databasePath)) {
		return null;
	}

	const version = existingSchemaVersion(databasePath);

	if (version !== expectedVersion) {
		return backupIncompatibleDatabase(databasePath, version);
	}

	return existingDatabasePassesQuickCheck(databasePath) ? null : backupIncompatibleDatabase(databasePath, version);
};

/**
 * Opens the writer and reader connections for one index database.
 *
 * A database bound to another checkout is rejected and incompatible derived
 * data is moved aside before the writer opens the file.
 *
 * @param databasePath - SQLite file path, or `:memory:` for a single connection.
 * @param rootDir - Canonical workspace root requesting the database.
 * @returns Writer and read-only connections to the current schema.
 * @throws {@link Error} When the database belongs to a different workspace root.
 */
type DatabaseConnectionsType = Readonly<{writer: DatabaseSync; reader: DatabaseSync}>;

const configureConnection = (database: DatabaseSync): void => {
	database.exec('pragma foreign_keys = on; pragma busy_timeout = 5000; pragma mmap_size = 1073741824; pragma cache_size = -32768');
};

const openConnections = (databasePath: string, initialize?: (writer: DatabaseSync) => void): DatabaseConnectionsType => {
	const writer = new DatabaseSync(databasePath);
	let reader: DatabaseSync | undefined;

	try {
		configureConnection(writer);
		initialize?.(writer);
		applyWalPolicy(writer);
		reader = databasePath === ':memory:' ? writer : new DatabaseSync(databasePath, {readOnly: true});
		if (reader !== writer) {
			configureConnection(reader);
		}

		return {writer, reader};
	} catch (error) {
		if (reader !== writer) {
			reader?.close();
		}
		writer.close();
		throw error;
	}
};

export const openDatabaseConnections = (databasePath: string, rootDir?: string): DatabaseConnectionsType => {
	let recoveryPath: string | null = null;

	if (databasePath !== ':memory:') {
		mkdirSync(path.dirname(databasePath), {recursive: true});
		assertWorkspaceBinding(databasePath, rootDir);
		recoveryPath = recreateIfIncompatible(databasePath, SCHEMA_VERSION);
	}

	return openConnections(databasePath, (writer) => {
		writer.exec('pragma journal_mode = wal');
		writer.exec(SCHEMA_SQL);

		// Keep recovery points until a replacement has passed its integrity check.
		if (recoveryPath !== null) {
			verifyDatabaseIntegrity(writer);
			pruneSchemaBackups(databasePath, recoveryPath);
		}
	});
};

const openInitializedDatabaseConnections = (databasePath: string, rootDir: string | undefined, quickCheck: boolean): DatabaseConnectionsType | null => {
	if (databasePath === ':memory:' || !existsSync(databasePath)) {
		return null;
	}

	assertWorkspaceBinding(databasePath, rootDir);
	if (existingSchemaVersion(databasePath) !== SCHEMA_VERSION || (quickCheck && !existingDatabasePassesQuickCheck(databasePath))) {
		return null;
	}

	return openConnections(databasePath);
};

/**
 * Performs write-side housekeeping on bootstrapped or lease-owned storage.
 * @param connections - Active writer and reader.
 * @param context - Working-copy and project identity.
 */
export const prepareBuildStorage = (connections: DatabaseConnectionsType, context: DatabaseOpenContextType): void => {
	runSqliteOperation('database-maintenance', () => {
		const {writer, reader} = connections;
		pruneDeadArtifacts(writer);
		ensureIdentity({writer, reader, context});
		writer.exec(
			`delete from generation
			 where state = 'failed'
			 or (state = 'building' and julianday(started_at) < julianday('now', '-1 hour'))`,
		);
		ensureStatistics(reader, writer);
	});
};

export const openIndexStorage = (
	databasePath: string,
	context: DatabaseOpenContextType,
	contender?: Readonly<{quickCheck: boolean}>,
): DatabaseConnectionsType & Readonly<{owner: ProcessOwnerType | null}> =>
	runSqliteOperation('database-open', () => {
		const owner = databasePath === ':memory:' ? null : registerProcessOwner(databasePath);
		let connections: DatabaseConnectionsType | null = null;
		try {
			if (contender !== undefined) {
				connections = openInitializedDatabaseConnections(databasePath, context.rootDir, contender.quickCheck);
			}
			if (connections === null) {
				connections = openDatabaseConnections(databasePath, context.rootDir);
				prepareBuildStorage(connections, context);
				ensureMetadata(connections.writer);
				checkpointWal(connections.writer);
			}
			debug('database opened', {path: databasePath, projectId: context.projectId});
			return {...connections, owner};
		} catch (error) {
			if (connections !== null && connections.writer !== connections.reader) {
				connections.reader.close();
			}
			connections?.writer.close();
			owner?.release();
			throw error;
		}
	});

const openReadOnlyDatabaseConnection = (databasePath: string, rootDir?: string): Readonly<{reader: DatabaseSync; hasPublication: boolean}> => {
	if (databasePath === ':memory:') {
		throw new Error('A read-only index requires a file-backed database');
	}

	assertWorkspaceBinding(databasePath, rootDir);
	const reader = new DatabaseSync(databasePath, {readOnly: true});

	try {
		reader.exec('pragma busy_timeout = 5000');
		const hasPublication = readSnapshot(reader, null, () => {
			// Pin the snapshot before preparing a statement that loads the schema and its planner statistics.
			reader.exec('pragma main.schema_version');
			const version = reader.prepare("select value from metadata where key = 'schema_version'").get();

			if (version === undefined || asString(version, 'value') !== SCHEMA_VERSION) {
				throw new Error(`Unsupported index schema version; expected ${SCHEMA_VERSION}`);
			}

			return readPublishedGeneration(reader) !== null;
		});
		reader.exec('pragma foreign_keys = on');
		reader.exec('pragma mmap_size = 1073741824');
		reader.exec('pragma cache_size = -32768');
		return {reader, hasPublication};
	} catch (error) {
		reader.close();
		throw error;
	}
};

/**
 * Opens a query-only reader after the execution worker initialized storage.
 *
 * @param databasePath - Existing SQLite index path.
 * @param rootDir - Canonical workspace root requesting the database.
 * @returns A reader that refreshes its connection if opened before publication.
 */
export const openReadOnlyIndexReader = (databasePath: string, rootDir?: string): IndexReader => {
	const {reader, hasPublication} = openReadOnlyDatabaseConnection(databasePath, rootDir);
	return new IndexReader(reader, hasPublication ? null : (): DatabaseSync => openReadOnlyDatabaseConnection(databasePath, rootDir).reader);
};
