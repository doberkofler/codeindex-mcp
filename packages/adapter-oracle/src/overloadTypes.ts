import {scopedObjectTypeName, type ObjectTypeHierarchyType} from './objectTypeHierarchy.ts';
import {type OracleDeclarationType, type OracleTypeReferenceType} from './syntax.ts';

const TYPE_EQUIVALENTS: Readonly<Record<string, string>> = {
	VARCHAR: 'VARCHAR2',
	NVARCHAR: 'NVARCHAR2',
	DECIMAL: 'NUMBER',
	NUMERIC: 'NUMBER',
	INT: 'INTEGER',
	SMALLINT: 'INTEGER',
};

const NUMERIC_FAMILY = new Set([
	'NUMBER',
	'PLS_INTEGER',
	'SIMPLE_INTEGER',
	'BINARY_INTEGER',
	'INTEGER',
	'INT',
	'SMALLINT',
	'DECIMAL',
	'NUMERIC',
	'FLOAT',
	'REAL',
	'BINARY_FLOAT',
	'BINARY_DOUBLE',
	'NATURAL',
	'NATURALN',
	'POSITIVE',
	'POSITIVEN',
]);

const CHARACTER_FAMILY = new Set(['VARCHAR2', 'VARCHAR', 'CHAR', 'NCHAR', 'NVARCHAR2', 'CLOB', 'NCLOB', 'LONG']);

const JSON_PARENTS: Readonly<Record<string, string>> = {
	JSON_OBJECT_T: 'JSON_ELEMENT_T',
	JSON_ARRAY_T: 'JSON_ELEMENT_T',
};
const NATIVE_JSON_TYPES = new Set(['JSON_ELEMENT_T', 'JSON_OBJECT_T', 'JSON_ARRAY_T', 'JSON_SCALAR_T']);
const NATIVE_JSON_OWNERS = new Set(['SYS', '"SYS"']);
const NON_OBJECT_TYPES = new Set(['BOOLEAN', 'DATE', 'TIMESTAMP', 'INTERVAL', 'RAW', 'BLOB', 'BFILE', 'ROWID', 'UROWID']);
const LOCAL_TYPES = new Set(['collection_type', 'record_type', 'ref_cursor_type', 'subtype']);
const RECORD_TYPE_PREFIX = 'record:';

export const canonicalType = (canonical: string): string => TYPE_EQUIVALENTS[canonical] ?? canonical;

const familyOf = (canonical: string): string | null => {
	if (NUMERIC_FAMILY.has(canonical)) {
		return 'numeric';
	}

	return CHARACTER_FAMILY.has(canonical) ? 'character' : null;
};

export const typesCompatible = (argument: string, expected: string, exact: boolean): boolean => {
	if (argument === expected || JSON_PARENTS[argument] === expected) {
		return true;
	}

	const family = exact ? null : familyOf(argument);
	return family !== null && family === familyOf(expected);
};

type ObjectCompatibilityType = 'compatible' | 'incompatible' | 'unknown' | 'not-applicable';

const isBuiltInType = (type: string): boolean => NATIVE_JSON_TYPES.has(type) || NON_OBJECT_TYPES.has(type) || familyOf(type) !== null;

const isKnownNonAuthoredType = (type: string): boolean => type.startsWith(RECORD_TYPE_PREFIX) || isBuiltInType(type);

const unrelatedTypes = (
	argument: string,
	expected: string,
	actualAncestors: readonly string[] | undefined,
	expectedAncestors: readonly string[] | undefined,
): ObjectCompatibilityType => {
	const knownArgument = actualAncestors !== undefined || isKnownNonAuthoredType(argument);
	const knownExpected = expectedAncestors !== undefined || isKnownNonAuthoredType(expected);

	return knownArgument && knownExpected ? 'incompatible' : 'unknown';
};

export const objectCompatibility = (
	hierarchy: ObjectTypeHierarchyType | undefined,
	input: Readonly<{argument: string; expected: string | null; mode: OracleDeclarationType['parameters'][number]['mode']; partial: boolean}>,
): ObjectCompatibilityType => {
	const {argument, expected, mode, partial} = input;
	const actualAncestors = hierarchy?.get(argument);
	const expectedAncestors = expected === null ? undefined : hierarchy?.get(expected);

	if (actualAncestors === undefined && expectedAncestors === undefined) {
		return 'not-applicable';
	}

	if (partial || actualAncestors === null || expectedAncestors === null || expected === null) {
		return 'unknown';
	}

	if (argument === expected) {
		return 'compatible';
	}

	if (actualAncestors?.includes(expected) === true) {
		return mode === 'IN' ? 'compatible' : 'unknown';
	}

	return unrelatedTypes(argument, expected, actualAncestors, expectedAncestors);
};

const localTypeIdentityOf = (kind: OracleDeclarationType['kind'], symbolId: string | null, native: boolean, fallback: string): string | null => {
	if (kind === 'record_type' && symbolId !== null) {
		return `${RECORD_TYPE_PREFIX}${symbolId}`;
	}

	// Other local declarations can shadow built-in names without proving a type identity.
	return native || isBuiltInType(fallback) ? null : fallback;
};

export const declaredTypeIdentityOf = (
	hierarchy: ObjectTypeHierarchyType | undefined,
	input: Readonly<{
		schema: string;
		reference: OracleTypeReferenceType;
		localType: OracleDeclarationType['kind'] | undefined;
		localSymbolId: string | null;
		fallback: string;
	}>,
): string | null => {
	const {schema, reference, localType, localSymbolId, fallback} = input;

	if (hierarchy === undefined) {
		return fallback;
	}

	if (reference.objectRef === true) {
		return null;
	}

	const {parts} = reference.name;
	const scoped = scopedObjectTypeName(parts, schema);
	const nativeName = scoped?.name ?? fallback;
	const native = NATIVE_JSON_TYPES.has(nativeName);

	if (localType !== undefined && LOCAL_TYPES.has(localType)) {
		return localTypeIdentityOf(localType, localSymbolId, native, fallback);
	}

	if (scoped !== null && hierarchy.has(scoped.key)) {
		return scoped.key;
	}

	if (!native) {
		return fallback;
	}

	return parts.length === 1 || (scoped !== null && NATIVE_JSON_OWNERS.has(scoped.schema)) ? nativeName : null;
};
