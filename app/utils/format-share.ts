export const formatShare = (part: number, whole: number) => {
	const share = (part / whole * 100).toFixed(1);

	if (part > 0 && share === '0.0') {
		return '<0.1%';
	}

	if (part < whole && share === '100.0') {
		return '>99.9%';
	}

	return `${share}%`;
};
