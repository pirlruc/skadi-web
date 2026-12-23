/** Amounts as bars inside a table, so the numbers can be read without the drawing. */

interface Bar {
  key: string;
  name: string;
  value: number;
  text: string;
}

/** Draw one bar for each row. All bars start at zero. */
export function Bars({
  caption,
  nameLabel,
  valueLabel,
  rows,
}: {
  caption: string;
  nameLabel: string;
  valueLabel: string;
  rows: readonly Bar[];
}) {
  const highest = Math.max(...rows.map((row) => row.value), 0);
  return (
    <table className="w-full text-sm">
      <caption className="pb-2 text-left text-sm font-medium text-ink">{caption}</caption>
      <thead className="sr-only">
        <tr>
          <th scope="col">{nameLabel}</th>
          <th scope="col">{valueLabel}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.key} className="hover:bg-strong">
            <th
              scope="row"
              className="w-px max-w-32 truncate py-1.5 pr-3 text-left font-normal text-ink sm:max-w-48"
            >
              {row.name}
            </th>
            <td className="py-1.5">
              <div className="flex items-center gap-2 border-l border-edge">
                <div
                  aria-hidden="true"
                  className="h-4 shrink-0 rounded-r bg-accent"
                  style={{ width: `${highest > 0 ? (row.value / highest) * 70 : 0}%` }}
                />
                <span className="whitespace-nowrap text-ink tabular-nums">{row.text}</span>
              </div>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
