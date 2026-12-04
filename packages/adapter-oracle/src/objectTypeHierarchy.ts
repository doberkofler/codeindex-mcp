import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';

import {decodeSourceBytes, type SourceFileType} from '@codeindex/adapter-sdk';

import {type OracleNamePartType} from './name.ts';
import {TokenCursor} from './tokenCursor.ts';
import {tokenizeOracleSource} from './tokenize.ts';

type ScopedNameType = Readonly<{schema: string; name: string; key: string}>;
export type ObjectTypeSpecType = Readonly<{
	key: string;
	definition: Readonly<{parent: string | null; extensible: boolean}> | null;
}>;

/** Schema-qualified object identities and their proven ancestors; null means incomplete evidence. */
export type ObjectTypeHierarchyType = ReadonlyMap<string, readonly string[] | null>;

const identifierIdentity = (canonical: string): string => (canonical.startsWith('"') ? canonical.slice(1, -1) : canonical);

export const scopedObjectTypeName = (parts: readonly OracleNamePartType[], defaultSchema: string): ScopedNameType | null => {
	const object = parts.at(-1);

	if (object === undefined || parts.length > 2) {
		return null;
	}

	const schema = (parts.length === 2 ? parts[0]?.canonical : defaultSchema) ?? defaultSchema;
	const name = identifierIdentity(object.canonical);

	return {schema, name, key: JSON.stringify([identifierIdentity(schema), name])};
};

// A prefilter only: tokenization distinguishes DDL from comments and literals.
const POSSIBLE_TYPE_HEADER = /\bCREATE(?:\s+(?:OR|REPLACE|EDITIONABLE|NONEDITIONABLE)\b)*\s*(?:TYPE\b|\/\*|--)/iu;

const typeNameIndexOf = (cursor: TokenCursor, start: number): number | null => {
	if (!cursor.word(start, 'CREATE')) {
		return null;
	}

	let index = cursor.word(start + 1, 'OR') && cursor.word(start + 2, 'REPLACE') ? start + 3 : start + 1;

	if (cursor.word(index, 'EDITIONABLE') || cursor.word(index, 'NONEDITIONABLE')) {
		index += 1;
	}

	return cursor.word(index, 'TYPE') && !cursor.word(index + 1, 'BODY') ? index + 1 : null;
};

const afterMemberList = (cursor: TokenCursor, index: number, required: boolean): number | null => {
	if (cursor.text(index) !== '(') {
		return required ? null : index;
	}

	const close = cursor.findBalancedClose(index, cursor.length - 1);
	return close === null || close === index + 1 ? null : close + 1;
};

const TYPE_MODIFIERS = new Set(['FINAL', 'INSTANTIABLE', 'PERSISTABLE']);

const extensibilityOf = (cursor: TokenCursor, start: number): boolean | null => {
	let index = start;
	let extensible = false;
	const seen = new Set<string>();

	while (!cursor.eof(index) && cursor.text(index) !== ';' && !cursor.isSlashBoundary(index)) {
		const negated = cursor.word(index, 'NOT');
		const modifier = cursor.upper(negated ? index + 1 : index);

		if (!TYPE_MODIFIERS.has(modifier) || seen.has(modifier)) {
			return null;
		}

		seen.add(modifier);
		extensible ||= modifier === 'FINAL' && negated;
		index += negated ? 2 : 1;
	}

	return extensible;
};

const afterTypeOptions = (cursor: TokenCursor, start: number): number => {
	const index = cursor.word(start, 'FORCE') ? start + 1 : start;
	return cursor.word(index, 'AUTHID') && (cursor.word(index + 1, 'CURRENT_USER') || cursor.word(index + 1, 'DEFINER')) ? index + 2 : index;
};

const definitionOf = (cursor: TokenCursor, start: number, schema: string): ObjectTypeSpecType['definition'] => {
	const index = afterTypeOptions(cursor, start);
	const under = cursor.word(index, 'UNDER');
	const parentName = under ? cursor.readQualifiedName(index + 1) : null;
	const parent = parentName === null ? null : scopedObjectTypeName(parentName.parts, schema);
	const root = (cursor.word(index, 'IS') || cursor.word(index, 'AS')) && cursor.word(index + 1, 'OBJECT');

	if (!root && parent === null) {
		return null;
	}

	const afterMembers = afterMemberList(cursor, parentName?.nextIndex ?? index + 2, root);
	const extensible = afterMembers === null ? null : extensibilityOf(cursor, afterMembers);

	return extensible === null ? null : {parent: parent?.key ?? null, extensible};
};

/**
 * Finds authored CREATE TYPE specifications without parsing type bodies.
 *
 * @param source - Authored source text.
 * @param filePath - Workspace-relative path.
 * @param defaultSchema - Owner used by an unqualified CREATE TYPE.
 * @returns Declared identities and the supported inheritance evidence.
 */
export const objectTypeSpecsOf = (source: string, filePath: string, defaultSchema: string): readonly ObjectTypeSpecType[] => {
	if (!POSSIBLE_TYPE_HEADER.test(source)) {
		return [];
	}

	const {tokens, diagnostics} = tokenizeOracleSource(source, filePath);
	const cursor = new TokenCursor(tokens);
	const conditional = tokens.some((token) => token.channel === 'visible' && token.text.toUpperCase() === '$IF');
	const specs: ObjectTypeSpecType[] = [];

	for (let index = 0; index < cursor.length; index += 1) {
		const start = typeNameIndexOf(cursor, index);
		const name = start === null ? null : cursor.readQualifiedName(start);
		const scoped = name === null ? null : scopedObjectTypeName(name.parts, defaultSchema);

		if (name !== null && scoped !== null) {
			const definition = diagnostics.length > 0 || conditional ? null : definitionOf(cursor, name.nextIndex, scoped.schema);
			specs.push({key: scoped.key, definition});
		}
	}

	return specs;
};

export const readObjectTypeSpecs = (file: SourceFileType, defaultSchema: string): readonly ObjectTypeSpecType[] => {
	const bytes = readFileSync(file.absolutePath);

	if (createHash('sha256').update(bytes).digest('hex') !== file.sha256) {
		throw new Error(`Object type specification changed during index build: ${file.path}`);
	}

	return objectTypeSpecsOf(decodeSourceBytes(bytes), file.path, defaultSchema);
};

const ancestorsOf = (definitions: ReadonlyMap<string, ObjectTypeSpecType['definition']>, key: string): readonly string[] | null => {
	const seen = new Set([key]);
	const ancestors: string[] = [];
	let definition = definitions.get(key);

	while (definition !== undefined && definition !== null && definition.parent !== null) {
		const {parent} = definition;
		const parentDefinition = definitions.get(parent);

		if (seen.has(parent) || parentDefinition?.extensible !== true) {
			return null;
		}

		seen.add(parent);
		ancestors.push(parent);
		definition = parentDefinition;
	}

	return definition === undefined || definition === null ? null : ancestors;
};

/**
 * Requires unique declarations and a complete, acyclic inheritance chain.
 *
 * @param specs - Object type inputs selected by one manifest.
 * @returns The graph of provable ancestor relationships.
 */
export const buildObjectTypeHierarchy = (specs: readonly ObjectTypeSpecType[]): ObjectTypeHierarchyType => {
	const definitions = new Map<string, ObjectTypeSpecType['definition']>();

	for (const {key, definition} of specs) {
		definitions.set(key, definitions.has(key) ? null : definition);
	}

	return new Map([...definitions.keys()].map((key) => [key, ancestorsOf(definitions, key)]));
};
