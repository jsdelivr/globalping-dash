// Reads a comma-separated query value; a missing value, or one with any unknown item, selects all values.
export const parseQueryList = <T extends string>(value: unknown, knownValues: readonly T[]): T[] => {
	const values = typeof value === 'string' ? value.split(',') : [];

	if (!values.length || !values.every(item => knownValues.includes(item as T))) {
		return [ ...knownValues ];
	}

	return knownValues.filter(item => values.includes(item));
};

// A sole selected value can't be unselected, so its option is disabled. PrimeVue's keyboard select-all and range selection
// skip disabled options, so the value is kept through those too.
export const keepSoleSelected = <T extends string>(values: T[], selected: T[], knownValues: readonly T[]): T[] => {
	return selected.length === 1 ? knownValues.filter(item => item === selected[0] || values.includes(item)) : values;
};

export const isSoleSelected = (selected: string[]) => (option: { value: string }) => selected.length === 1 && selected[0] === option.value;

// Leaves the key out of the URL when all values are selected.
export const serializeQueryList = <T extends string>(values: T[], knownValues: readonly T[]) => {
	return values.length === knownValues.length ? undefined : knownValues.filter(item => values.includes(item)).join(',');
};
