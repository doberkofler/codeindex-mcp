import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';

import {decodeSourceBytes, type SourceFileType} from '@codeindex/adapter-sdk';

import {type OracleNamePartType} from './name.ts';
import {TokenCursor} from './tokenCursor.ts';
import {tokenizeOracleSource} from './tokenize.ts';

type ScopedNameType = Readonly<{schema: string; name: string; key: string}>;
type ObjectTypeSpecType = Readonly<{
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

const typeNameIndexOf = (cursor: TokenCursor): number | null => {
	if (!cursor.word(0, 'CREATE')) {
		return null;
	}

	let index = cursor.word(1, 'OR') && cursor.word(2, 'REPLACE') ? 3 : 1;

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

	index += cursor.text(index) === ';' ? 1 : 0;
	index += cursor.isSlashBoundary(index) ? 1 : 0;
	return cursor.eof(index) ? extensible : null;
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
 * Reads the header of a single authored CREATE TYPE specification.
 *
 * @param file - Scanned evidence file and digest.
 * @param defaultSchema - Owner used by an unqualified CREATE TYPE.
 * @returns Scoped declaration with evidence when supported, or null without an identifiable declaration.
 * @throws {Error} When the scanned file changed before extraction.
 */
export const readObjectTypeSpec = (file: SourceFileType, defaultSchema: string): ObjectTypeSpecType | null => {
	const bytes = readFileSync(file.absolutePath);

	if (createHash('sha256').update(bytes).digest('hex') !== file.sha256) {
		throw new Error(`Object type specification changed during index build: ${file.path}`);
	}

	const {tokens, diagnostics} = tokenizeOracleSource(decodeSourceBytes(bytes), file.path);
	const cursor = new TokenCursor(tokens);
	const start = typeNameIndexOf(cursor);
	const name = start === null ? null : cursor.readQualifiedName(start);
	const scoped = name === null ? null : scopedObjectTypeName(name.parts, defaultSchema);

	if (name === null || scoped === null) {
		return null;
	}

	const conditional = tokens.some((token) => token.channel === 'visible' && token.text.toUpperCase() === '$IF');
	const definition = diagnostics.length > 0 || conditional ? null : definitionOf(cursor, name.nextIndex, scoped.schema);

	return {key: scoped.key, definition};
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
