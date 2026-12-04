import {type OracleFileAnalysisType} from './extractSymbols.ts';
import {builtInReturnTypeOf} from './builtInReturnTypes.ts';
import {canonicalType, declaredTypeIdentityOf, objectCompatibility, typesCompatible} from './overloadTypes.ts';
import {type ChoiceCandidateType, type ResolutionType, type ResolveStateType} from './resolveReferences.ts';
import {type OracleDeclarationType, type OracleReferenceSiteType, type OracleTypeReferenceType} from './syntax.ts';
import {tableColumnTypeOf} from './tableColumns.ts';

/**
 * Name resolution callbacks the type layer needs.
 *
 * They are injected so that type inference never depends on the scope resolver
 * module and cannot create an import cycle.
 */
export type ResolutionServicesType = Readonly<{
	resolveSimpleAt: (state: ResolveStateType, startDeclaration: number, canonical: string, site: OracleReferenceSiteType) => ResolutionType;
	resolveMember: (state: ResolveStateType, parts: OracleReferenceSiteType['name']['parts'], site: OracleReferenceSiteType) => string | null;
	resolveSite: (state: ResolveStateType, site: OracleReferenceSiteType) => ResolutionType;
	syntheticSite: (declaration: OracleDeclarationType, declarationIndex: number) => OracleReferenceSiteType;
}>;

/** One declaration resolved in its owning file, used for type resolution. */
export type LocatedDeclarationType = Readonly<{declaration: OracleDeclarationType; file: OracleFileAnalysisType; fileIndex: number; index: number}>;

/** Either form of a declaration target: an identifier or a located declaration. */
type TypeSourceType = Readonly<{symbolId: string}> | Readonly<{located: LocatedDeclarationType}>;

/**
 * Locates the declaration a symbol identifier belongs to.
 *
 * @param state - Resolution state.
 * @param symbolId - Symbol identifier.
 * @returns The declaration and its file, or null when unresolved.
 */
export const declarationAt = (state: ResolveStateType, symbolId: string): LocatedDeclarationType | null => {
	const location = state.symbolDeclarations.get(symbolId);

	if (location === undefined) {
		return null;
	}

	const file = state.input.files[location.fileIndex];
	const declaration = file?.parse.declarations[location.declarationIndex];

	return file === undefined || declaration === undefined ? null : {declaration, file, fileIndex: location.fileIndex, index: location.declarationIndex};
};

type TypeBindingType = Readonly<{symbolId: string | null; columnType?: ResolutionType['columnType']}>;

const resolveTypeBinding = (
	services: ResolutionServicesType,
	state: ResolveStateType,
	site: OracleReferenceSiteType,
	reference: OracleTypeReferenceType,
): TypeBindingType => {
	const {parts} = reference.name;
	const [first] = parts;

	if (parts.length === 1 && first !== undefined) {
		return services.resolveSimpleAt(state, site.enclosing, first.canonical, site);
	}

	const column = reference.anchored && (parts.length === 2 || parts.length === 3) ? parts.at(-1) : undefined;

	if (column !== undefined && state.tableColumns !== undefined) {
		const unit = state.file.parse.units[site.unit];
		const columnType = tableColumnTypeOf(state.tableColumns, unit, parts.slice(0, -1), column);

		if (columnType !== undefined && first !== undefined) {
			const defaultSchema = unit?.schema.canonical ?? state.input.defaultSchema;
			const anchorState = defaultSchema === state.input.defaultSchema ? state : {...state, input: {...state.input, defaultSchema}};
			const anchorSite = {...site, name: reference.name, kind: 'type-anchor'} as const;
			// A local or package value in scope shadows a same-named table.
			const base = services.resolveSimpleAt(anchorState, site.enclosing, first.canonical, anchorSite);

			if (base.outcome !== 'no-declaration') {
				return services.resolveSite(anchorState, anchorSite);
			}

			const symbolId = services.resolveMember(anchorState, parts, anchorSite);

			return symbolId === null ? {symbolId, columnType} : {symbolId};
		}
	}

	return {symbolId: services.resolveMember(state, parts, site)};
};

type TypeTargetType = Readonly<{
	state: ResolveStateType;
	reference: OracleTypeReferenceType;
	canonical: string;
	binding: TypeBindingType;
}>;

const schemaOf = (state: ResolveStateType, declaration: OracleDeclarationType): string =>
	state.file.parse.units[declaration.unit]?.schema.canonical ?? state.input.defaultSchema;

const typeTargetOf = (services: ResolutionServicesType, state: ResolveStateType, located: LocatedDeclarationType): TypeTargetType | null => {
	const [reference] = located.declaration.typeReferences;

	if (reference === undefined || reference.rowType) {
		return null;
	}

	const canonical = reference.name.parts.at(-1)?.canonical ?? '';

	if (canonical === '') {
		return null;
	}

	const targetState: ResolveStateType = located.file === state.file ? state : {...state, fileIndex: located.fileIndex, file: located.file};
	const site = services.syntheticSite(located.declaration, located.index);

	return {state: targetState, reference, canonical, binding: resolveTypeBinding(services, targetState, site, reference)};
};

/**
 * Resolves the scalar identity a declaration was declared with.
 *
 * Subtype aliases are followed so that `SUBTYPE money IS NUMBER` compares as
 * `NUMBER`. An anchor supplies a type only when its target type is known.
 *
 * @param services - Injected name resolution callbacks.
 * @param state - Resolution state.
 * @param source - Symbol identifier or located declaration.
 * @param depth - Current alias depth.
 * @returns The canonical type identity, or null when it is unknown.
 */
const typeIdentityOf = (services: ResolutionServicesType, state: ResolveStateType, source: TypeSourceType, depth: number): string | null => {
	if (depth > 4) {
		return null;
	}

	const located = 'located' in source ? source.located : declarationAt(state, source.symbolId);

	if (located === null) {
		return null;
	}

	const target = typeTargetOf(services, state, located);

	if (target === null) {
		return null;
	}

	if (target.reference.anchored) {
		const {symbolId, columnType} = target.binding;
		return symbolId === null ? (columnType ?? null) : typeIdentityOf(services, target.state, {symbolId}, depth + 1);
	}

	const declaration = target.binding.symbolId === null ? null : declarationAt(target.state, target.binding.symbolId);

	if (declaration?.declaration.kind === 'subtype') {
		return typeIdentityOf(services, target.state, {located: declaration}, depth + 1);
	}

	return declaredTypeIdentityOf(target.state.input.objectTypes, {
		schema: schemaOf(target.state, located.declaration),
		reference: target.reference,
		localType: declaration?.declaration.kind,
		localSymbolId: target.binding.symbolId,
		fallback: canonicalType(declaration?.declaration.name.canonical ?? target.canonical),
	});
};

/**
 * Resolves the element type identity of a declaration whose type is a collection.
 *
 * @param services - Injected name resolution callbacks.
 * @param state - Resolution state.
 * @param symbolId - Collection declaration identifier.
 * @param depth - Current alias depth.
 * @returns The element type identity, or null when it is unknown.
 */
const collectionElementTypeOf = (services: ResolutionServicesType, state: ResolveStateType, symbolId: string, depth: number): string | null => {
	if (depth > 4) {
		return null;
	}

	const located = declarationAt(state, symbolId);
	const target = located === null ? null : typeTargetOf(services, state, located);

	const resolved = target?.binding.symbolId ?? null;

	if (target === null || resolved === null) {
		return null;
	}

	const declaration = declarationAt(target.state, resolved);

	if (declaration?.declaration.kind === 'subtype') {
		return collectionElementTypeOf(services, target.state, resolved, depth + 1);
	}

	return declaration?.declaration.kind === 'collection_type' ? typeIdentityOf(services, target.state, {located: declaration}, depth + 1) : null;
};

type ArgumentTypeContextType = Readonly<{
	services: ResolutionServicesType;
	state: ResolveStateType;
	site: OracleReferenceSiteType;
	depth: number;
}>;

const argumentSiteOf = (site: OracleReferenceSiteType, argument: NonNullable<OracleReferenceSiteType['arguments']>[number]): OracleReferenceSiteType | null => {
	if (argument.leadName === undefined) {
		return null;
	}

	return {
		name: argument.leadName,
		range: argument.range,
		nameRange: argument.range,
		unit: site.unit,
		enclosing: site.enclosing,
		kind: argument.invocation === undefined ? 'reference' : 'call',
		argumentCount: argument.invocation?.length ?? null,
		argumentNames: argument.invocation?.flatMap((value) => (value.name === null ? [] : [value.name])) ?? [],
		...(argument.invocation === undefined ? {} : {arguments: argument.invocation}),
		rowType: false,
	};
};

const resolvedArgumentTypeOf = (context: ArgumentTypeContextType, argument: NonNullable<OracleReferenceSiteType['arguments']>[number]): string | null => {
	const argumentSite = argumentSiteOf(context.site, argument);

	if (argumentSite === null) {
		return null;
	}

	const resolution = context.services.resolveSite(context.state, argumentSite);

	if (resolution.symbolId === null) {
		return argument.indexed === true ? null : (resolution.columnType ?? null);
	}

	const identity = typeIdentityOf(context.services, context.state, {symbolId: resolution.symbolId}, 1);

	if ((argument.invocation === undefined && argument.indexed !== true) || identity === null) {
		return identity;
	}

	if (declarationAt(context.state, resolution.symbolId)?.declaration.kind === 'function') {
		return identity;
	}

	const element = collectionElementTypeOf(context.services, context.state, resolution.symbolId, 0);
	return element ?? (context.state.input.objectTypes?.has(identity) === true ? null : identity);
};

// Keep the existing expression heuristics without adding table evidence to a leading fragment.
const withoutPartialTableTypes = (state: ResolveStateType, argument: NonNullable<OracleReferenceSiteType['arguments']>[number]): ResolveStateType =>
	argument.partialExpression === true && state.tableColumns !== undefined ? {...state, tableColumns: undefined} : state;

/**
 * Resolves the static type of one call argument.
 *
 * @param context - Resolution services, owning site, and recursion depth.
 * @param argument - Argument shape read by the parser.
 * @returns The canonical type identity, or null when it is unknown.
 */
const argumentTypeOf = (context: ArgumentTypeContextType, argument: NonNullable<OracleReferenceSiteType['arguments']>[number]): string | null => {
	if (context.depth > 4) {
		return null;
	}

	if (argument.literalType !== undefined) {
		return canonicalType(argument.literalType);
	}

	const state = withoutPartialTableTypes(context.state, argument);
	const builtIn = builtInReturnTypeOf(argument, context.depth, (nested, depth) => argumentTypeOf({...context, state, depth}, nested));

	return builtIn ?? resolvedArgumentTypeOf({...context, state}, argument);
};

type ParameterMatchType = Readonly<{
	parameter: OracleDeclarationType['parameters'][number];
	argument: NonNullable<OracleReferenceSiteType['arguments']>[number];
}>;

const parameterMatchesOf = (candidate: ChoiceCandidateType, site: OracleReferenceSiteType): readonly ParameterMatchType[] => {
	const {parameters} = candidate.declaration;
	const args = site.arguments;

	if (args === undefined || args.length === 0) {
		return [];
	}

	if (site.argumentNames.length === 0) {
		return args.flatMap((argument, position) => {
			const parameter = parameters[position];
			return parameter === undefined ? [] : [{parameter, argument}];
		});
	}

	const byName = new Map(parameters.map((parameter) => [parameter.name.canonical, parameter]));
	const used = new Set<string>();
	const matches: ParameterMatchType[] = [];
	let position = 0;

	for (const argument of args) {
		const named = argument.name === null ? undefined : byName.get(argument.name);

		if (named !== undefined) {
			used.add(named.name.canonical);
			matches.push({parameter: named, argument});
			continue;
		}

		while (position < parameters.length && used.has(parameters[position]?.name.canonical ?? '')) {
			position += 1;
		}

		const parameter = parameters[position];

		if (parameter !== undefined) {
			used.add(parameter.name.canonical);
			matches.push({parameter, argument});
		}
	}

	return matches;
};

const candidateTypeLocation = (
	state: ResolveStateType,
	candidate: ChoiceCandidateType,
	reference: OracleTypeReferenceType,
): Readonly<{fileIndex: number; declarationIndex: number}> | undefined => {
	const location = state.symbolDeclarations.get(candidate.symbolId);

	const needsAuthoredScope =
		state.input.objectTypes !== undefined || (reference.anchored && reference.name.parts.length >= 2 && state.tableColumns !== undefined);

	if (!needsAuthoredScope || location === undefined) {
		return location;
	}

	// A spec and body share an ID, but type lookup can depend on the candidate's authored scope.
	if (state.input.files[location.fileIndex]?.parse.declarations[location.declarationIndex] === candidate.declaration) {
		return location;
	}

	const fileIndex = state.input.files.findIndex((file) => file.path === candidate.path);
	const declarationIndex = state.input.files[fileIndex]?.parse.declarations.indexOf(candidate.declaration) ?? -1;

	return declarationIndex < 0 ? undefined : {fileIndex, declarationIndex};
};

const candidateTypeTargetOf = (
	services: ResolutionServicesType,
	state: ResolveStateType,
	candidate: ChoiceCandidateType,
	reference: OracleTypeReferenceType,
): Readonly<{state: ResolveStateType; binding: TypeBindingType}> | null => {
	const location = candidateTypeLocation(state, candidate, reference);
	const file = location === undefined ? undefined : state.input.files[location.fileIndex];

	if (location === undefined || file === undefined) {
		return null;
	}

	const targetState: ResolveStateType = file === state.file ? state : {...state, fileIndex: location.fileIndex, file};
	const site = services.syntheticSite(candidate.declaration, location.declarationIndex);

	return {state: targetState, binding: resolveTypeBinding(services, targetState, site, reference)};
};

// Keep built-in spellings intact when an unrelated declaration shares their name.
const parameterTypeIdentityOf = (
	services: ResolutionServicesType,
	state: ResolveStateType,
	candidate: ChoiceCandidateType,
	reference: NonNullable<OracleDeclarationType['typeReferences']>[number],
): string | null => {
	const canonical = canonicalType(reference.name.parts.at(-1)?.canonical ?? '');
	const resolved = candidateTypeTargetOf(services, state, candidate, reference);

	if (resolved === null) {
		return reference.anchored ? null : canonical;
	}

	if (reference.anchored) {
		const {symbolId, columnType} = resolved.binding;
		return symbolId === null ? (columnType ?? null) : typeIdentityOf(services, resolved.state, {symbolId}, 0);
	}

	const target = resolved.binding.symbolId === null ? null : declarationAt(resolved.state, resolved.binding.symbolId);

	return target?.declaration.kind === 'subtype'
		? (typeIdentityOf(services, resolved.state, {located: target}, 0) ?? canonical)
		: declaredTypeIdentityOf(state.input.objectTypes, {
				schema: schemaOf(resolved.state, candidate.declaration),
				reference,
				localType: target?.declaration.kind,
				localSymbolId: resolved.binding.symbolId,
				fallback: canonical,
			});
};

type CandidateCompatibilityType = 'compatible' | 'incompatible' | 'uncertain-object';

const candidateCompatibility = (
	services: ResolutionServicesType,
	state: ResolveStateType,
	candidate: ChoiceCandidateType,
	input: Readonly<{site: OracleReferenceSiteType; exact: boolean}>,
): CandidateCompatibilityType => {
	let uncertainObject = false;

	for (const {parameter, argument} of parameterMatchesOf(candidate, input.site)) {
		if (parameter.mode === 'OUT') {
			continue;
		}

		const argumentType = argumentTypeOf({services, state, site: input.site, depth: 0}, argument);
		const parameterType = parameter.typeReferences.at(0);

		if (argumentType === null) {
			continue;
		}

		const expected =
			parameterType === undefined || parameterType.rowType
				? null
				: parameterTypeIdentityOf(services, withoutPartialTableTypes(state, argument), candidate, parameterType);
		const objectMatch = objectCompatibility(state.input.objectTypes, {
			argument: argumentType,
			expected,
			mode: parameter.mode,
			partial: argument.partialExpression === true,
		});

		if (objectMatch === 'unknown') {
			uncertainObject = true;
		}

		if (
			objectMatch === 'incompatible' ||
			(objectMatch === 'not-applicable' && expected !== null && expected !== '' && !typesCompatible(argumentType, expected, input.exact))
		) {
			return 'incompatible';
		}
	}

	return uncertainObject ? 'uncertain-object' : 'compatible';
};

/**
 * Narrows callable candidates by the static types of their arguments.
 *
 * A parameter whose direction is `OUT` receives no value, so it never
 * discriminates. When no candidate accepts every known argument type the
 * filter is abandoned: an unknown or mismatched static type must not turn a
 * valid call into an arbitrary choice.
 *
 * @param services - Injected name resolution callbacks.
 * @param state - Resolution state.
 * @param candidates - Callable candidates that already fit by arity.
 * @param input - Call site and whether only exact type matches may qualify.
 * @returns Candidates whose parameter types accept every known argument type.
 */
export const filterByTypes = (
	services: ResolutionServicesType,
	state: ResolveStateType,
	candidates: readonly ChoiceCandidateType[],
	input: Readonly<{site: OracleReferenceSiteType; exact: boolean}>,
): readonly ChoiceCandidateType[] => {
	const fitting = candidates.flatMap((candidate) => {
		const compatibility = candidateCompatibility(services, state, candidate, input);
		return compatibility === 'incompatible' ? [] : [{candidate, compatibility}];
	});

	// Elimination cannot select an overload whose object-type compatibility is unproven.
	return fitting.length === 1 && fitting[0]?.compatibility === 'uncertain-object' ? candidates : fitting.map(({candidate}) => candidate);
};
