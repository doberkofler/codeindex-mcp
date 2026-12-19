import path from 'node:path';

import {type Node, SyntaxKind} from 'typescript/ast';
import * as is from 'typescript/ast/is';
import {API, type Program} from 'typescript/sync';
import {afterAll} from 'vitest';

/**
 * Open a compiler project independent of the adapter.
 * @param root - Directory containing tsconfig.json.
 * @returns A program released after the suite.
 */
export const referenceProgram = (root: string): Program => {
	const api = new API({cwd: root});
	try {
		const configFileName = path.join(root, 'tsconfig.json');
		const config = api.readConfigFile(configFileName);
		if (config.error !== undefined) {
			throw new Error(config.error.text);
		}

		const parsed = api.parseJsonConfigFileContent(config.config, {configFileName});
		if (parsed.errors.length > 0) {
			throw new Error(parsed.errors.map((error) => error.text).join('\n'));
		}

		const program = api.createProgram(parsed.fileNames, {...parsed.options, noEmit: true});

		afterAll(() => {
			try {
				program[Symbol.dispose]();
			} finally {
				api[Symbol.dispose]();
			}
		});

		return program;
	} catch (error) {
		api[Symbol.dispose]();
		throw error;
	}
};

export const declarationName = (program: Program, file: string, name: string, alias = false): Node => {
	const source = program.getSourceFile(file);
	if (source === undefined) {
		throw new Error(`Missing source file: ${file}`);
	}

	let found: Node | undefined;
	const visit = (node: Node): void => {
		const named =
			(alias && is.isExportSpecifier(node)) ||
			(!alias &&
				(is.isVariableDeclaration(node) ||
					is.isClassDeclaration(node) ||
					is.isTypeAliasDeclaration(node) ||
					is.isInterfaceDeclaration(node) ||
					is.isFunctionDeclaration(node) ||
					is.isMethodDeclaration(node) ||
					is.isPropertyDeclaration(node) ||
					is.isPropertySignatureDeclaration(node)));
		if (named && node.name?.getText(source) === name) {
			found = node.name;
		}
		node.forEachChild(visit);
	};
	visit(source);
	if (found === undefined) {
		throw new Error(`Missing declaration ${name} in ${file}`);
	}
	return found;
};

const isUsage = (node: Node, implementations: boolean): boolean => {
	for (let current = node; current.kind !== SyntaxKind.SourceFile; current = current.parent) {
		if (is.isImportDeclaration(current) || is.isExportDeclaration(current)) {
			return false;
		}
		if (implementations && is.isHeritageClause(current)) {
			return current.token === SyntaxKind.ImplementsKeyword;
		}
	}
	return !implementations;
};

/**
 * @param program - Project containing the declaration.
 * @param name - Declaration name or exported alias.
 * @param implementations - Restrict the controlled probe to explicit `implements` clauses.
 * @returns Unique absolute paths containing matching uses.
 */
export const referenceFiles = (program: Program, name: Node, implementations = false): readonly string[] => {
	const groups = program.getProject().languageService.getReferencedSymbolsForNode(name, name.getStart());
	const files = new Set<string>();
	for (const group of groups) {
		for (const handle of group.references) {
			const node = handle.resolve();
			if (node === undefined) {
				throw new Error(`Unresolved reference for ${name.getText()}`);
			}
			if (node !== name && isUsage(node, implementations)) {
				files.add(node.getSourceFile().fileName);
			}
		}
	}
	return [...files];
};
