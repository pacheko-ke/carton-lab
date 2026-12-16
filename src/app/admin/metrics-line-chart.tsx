type ChartSeries = {
  label: string;
  color: string;
  values: number[];
};

export default function MetricsLineChart({
  title,
  description,
  labels,
  series,
}: {
  title: string;
  description: string;
  labels: string[];
  series: ChartSeries[];
}) {
  const width = 720;
  const height = 270;
  const left = 46;
  const right = 704;
  const top = 18;
  const bottom = 222;
  const maxValue = Math.max(1, ...series.flatMap((line) => line.values));
  const x = (index: number) =>
    left + (labels.length <= 1 ? 0 : index / (labels.length - 1)) * (right - left);
  const y = (value: number) => bottom - (value / maxValue) * (bottom - top);
  const tickCount = 4;
  const labelStep = Math.max(1, Math.ceil(labels.length / 6));

  return (
    <figure className="admin-chart" aria-label={title}>
      <figcaption>
        <strong>{title}</strong>
        <span>{description}</span>
      </figcaption>
      {labels.length ? (
        <>
          <svg
            aria-label={`${title} line chart`}
            className="admin-chart-svg"
            role="img"
            viewBox={`0 0 ${width} ${height}`}
          >
            {Array.from({ length: tickCount + 1 }, (_, index) => {
              const value = Math.round((maxValue * (tickCount - index)) / tickCount);
              const lineY = y(value);
              return (
                <g key={`tick-${index}`}>
                  <line x1={left} x2={right} y1={lineY} y2={lineY} />
                  <text x={left - 9} y={lineY + 4} textAnchor="end">{value}</text>
                </g>
              );
            })}
            {series.map((line) => {
              const points = line.values
                .map((value, index) => `${x(index)},${y(value)}`)
                .join(" ");
              return (
                <g key={line.label}>
                  <polyline points={points} style={{ stroke: line.color }} />
                  {line.values.map((value, index) => (
                    <circle
                      key={`${line.label}-${index}`}
                      cx={x(index)}
                      cy={y(value)}
                      r="2.5"
                      style={{ fill: line.color }}
                    >
                      <title>{`${labels[index]}: ${line.label} ${value}`}</title>
                    </circle>
                  ))}
                </g>
              );
            })}
            {labels.map((label, index) =>
              index % labelStep === 0 || index === labels.length - 1 ? (
                <text className="admin-chart-x-label" key={`${label}-${index}`} x={x(index)} y={bottom + 22} textAnchor="middle">
                  {label}
                </text>
              ) : null,
            )}
          </svg>
          <div className="admin-chart-legend">
            {series.map((line) => (
              <span key={line.label}>
                <i style={{ backgroundColor: line.color }} />
                {line.label}
              </span>
            ))}
          </div>
        </>
      ) : (
        <p className="admin-chart-empty">No activity recorded in this period.</p>
      )}
    </figure>
  );
}
