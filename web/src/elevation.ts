/** Turn samples of a course into a drawing and its numbers. */

export const CHART = { width: 600, height: 160 } as const;

interface Profile {
  line: string;
  area: string;
  low: number;
  high: number;
  km: number;
}

/** Draw the samples, or return nothing when there are too few. */
export function drawProfile(samples: readonly (readonly [number, number])[]): Profile | null {
  const last = samples.at(-1);
  if (!last || samples.length < 2 || last[0] <= 0) {
    return null;
  }
  const heights = samples.map(([, height]) => height);
  const low = Math.min(...heights);
  const high = Math.max(...heights);
  const span = Math.max(high - low, 20);
  const points = samples.map(([km, height]) => {
    const x = (km / last[0]) * CHART.width;
    const y = CHART.height - 8 - ((height - low) / span) * (CHART.height - 16);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const area = `0,${CHART.height} ${points.join(" ")} ${CHART.width},${CHART.height}`;
  return {
    line: points.join(" "),
    area,
    low: Math.round(low),
    high: Math.round(high),
    km: last[0],
  };
}

/** Return the sample nearest to a share of the course. */
export function sampleAt(
  samples: readonly (readonly [number, number])[],
  share: number,
): readonly [number, number] | null {
  const end = samples.at(-1)?.[0] ?? 0;
  const wanted = Math.min(Math.max(share, 0), 1) * end;
  return samples.reduce<readonly [number, number] | null>(
    (best, sample) =>
      best === null || Math.abs(sample[0] - wanted) < Math.abs(best[0] - wanted) ? sample : best,
    null,
  );
}
