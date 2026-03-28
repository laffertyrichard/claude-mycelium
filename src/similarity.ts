export function jaroWinkler(s1: string, s2: string): number {
	const a = s1.toLowerCase();
	const b = s2.toLowerCase();

	if (a === b) return 1.0;
	if (a.length === 0 || b.length === 0) return 0.0;

	const matchWindow = Math.max(
		0,
		Math.floor(Math.max(a.length, b.length) / 2) - 1,
	);

	const aMatches = new Array<boolean>(a.length).fill(false);
	const bMatches = new Array<boolean>(b.length).fill(false);

	let matches = 0;
	let transpositions = 0;

	for (let i = 0; i < a.length; i++) {
		const start = Math.max(0, i - matchWindow);
		const end = Math.min(b.length - 1, i + matchWindow);

		for (let j = start; j <= end; j++) {
			if (bMatches[j] || a[i] !== b[j]) continue;
			aMatches[i] = true;
			bMatches[j] = true;
			matches++;
			break;
		}
	}

	if (matches === 0) return 0.0;

	let k = 0;
	for (let i = 0; i < a.length; i++) {
		if (!aMatches[i]) continue;
		while (!bMatches[k]) k++;
		if (a[i] !== b[k]) transpositions++;
		k++;
	}

	const jaro =
		(matches / a.length +
			matches / b.length +
			(matches - transpositions / 2) / matches) /
		3;

	let commonPrefix = 0;
	for (let i = 0; i < Math.min(4, Math.min(a.length, b.length)); i++) {
		if (a[i] === b[i]) commonPrefix++;
		else break;
	}

	return jaro + commonPrefix * 0.1 * (1 - jaro);
}

export function findBestMatch(
	label: string,
	candidates: ReadonlyArray<string>,
	threshold: number,
): string | null {
	let bestScore = 0;
	let bestMatch: string | null = null;

	for (const candidate of candidates) {
		const score = jaroWinkler(label, candidate);
		if (score >= threshold && score > bestScore) {
			bestScore = score;
			bestMatch = candidate;
		}
	}

	return bestMatch;
}
