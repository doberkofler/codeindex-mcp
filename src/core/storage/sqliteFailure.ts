const SQLITE_OPERATIONS = [
	'database-open',
	'database-maintenance',
	'acquire-write-transaction',
	'acquire-build-lease',
	'select-fact-rewrites',
	'delete-facts',
	'insert-facts',
	'validate-facts',
	'publish',
	'commit',
] as const;

type SqliteOperationType = (typeof SQLITE_OPERATIONS)[number];
const SQLITE_EXTENDED_CODE_MAX = 2_147_483_647;
const operations = new Set<string>(SQLITE_OPERATIONS);
const errorOperations = new WeakMap<object, SqliteOperationType>();

export const isSqliteOperation = (value: unknown): value is SqliteOperationType => typeof value === 'string' && operations.has(value);

export const isSqliteCode = (value: unknown): value is number =>
	typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= SQLITE_EXTENDED_CODE_MAX;

export const sqliteFailureOf = (error: unknown): Readonly<{sqliteCode: number | null; sqliteOperation: SqliteOperationType | null}> => {
	let sqliteOperation: SqliteOperationType | null = null;
	let current = error;
	const visited = new Set<object>();

	while (typeof current === 'object' && current !== null && !visited.has(current)) {
		visited.add(current);
		sqliteOperation = errorOperations.get(current) ?? sqliteOperation;

		if ('errcode' in current && isSqliteCode(current.errcode)) {
			return {sqliteCode: current.errcode, sqliteOperation};
		}

		current = current instanceof Error ? current.cause : undefined;
	}

	return {sqliteCode: null, sqliteOperation: null};
};

/**
 * Attaches bounded operation context while preserving the original error and cause.
 * @param operation - Operation running at the SQLite boundary.
 * @param action - Database work to perform.
 * @returns The action's result.
 */
export const runSqliteOperation = <ValueType>(operation: SqliteOperationType, action: () => ValueType): ValueType => {
	try {
		return action();
	} catch (error) {
		if (typeof error === 'object' && error !== null && !errorOperations.has(error)) {
			errorOperations.set(error, operation);
		}

		throw error;
	}
};
