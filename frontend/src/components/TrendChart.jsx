import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { formatDay } from '../format.js'
import { summarize } from '../trend.js'

const TICKS = [0, 2, 4, 6, 8, 10]

export default function TrendChart({ points, showStats = true }) {
  const { daysLogged, entries, overallAverage } = summarize(points)

  return (
    <>
      {showStats && (
        <dl className="trend-stats">
          <div>
            <dt>30-day average</dt>
            <dd>{overallAverage ?? '–'}</dd>
          </div>
          <div>
            <dt>Days with entries</dt>
            <dd>
              {daysLogged}
              <span className="muted"> / {points.length}</span>
            </dd>
          </div>
          <div>
            <dt>Entries</dt>
            <dd>{entries}</dd>
          </div>
        </dl>
      )}

      {daysLogged === 0 ? (
        <p className="empty-state">Nothing logged in the last 30 days, so there's no trend to show yet.</p>
      ) : (
        <figure className="chart" aria-label={`Average severity per day over the last 30 days. ${daysLogged} days have entries.`}>
          <ResponsiveContainer width="100%" height={280}>
            <LineChart data={points} margin={{ top: 8, right: 16, bottom: 0, left: -16 }}>
              <CartesianGrid stroke="var(--grid)" vertical={false} />
              <XAxis
                dataKey="date"
                tickFormatter={formatDay}
                interval="preserveStartEnd"
                minTickGap={24}
                tick={{ fill: 'var(--text-muted)', fontSize: 12 }}
                tickLine={false}
                axisLine={{ stroke: 'var(--border)' }}
              />
              {/* Fixed 0-10 scale, so a flat line at 2 never looks as alarming as one at 9. */}
              <YAxis
                domain={[0, 10]}
                ticks={TICKS}
                allowDecimals={false}
                tick={{ fill: 'var(--text-muted)', fontSize: 12 }}
                tickLine={false}
                axisLine={false}
              />
              <Tooltip content={<TrendTooltip />} cursor={{ stroke: 'var(--border-strong)' }} />
              {/* Straight segments: a smoothed curve would invent values between days.
                  connectNulls joins logged days across gaps; empty days stay null, not 0. */}
              <Line
                type="linear"
                dataKey="average"
                connectNulls
                stroke="var(--accent)"
                strokeWidth={2.5}
                dot={{ r: 3.5, fill: 'var(--accent)', strokeWidth: 0 }}
                activeDot={{ r: 6 }}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
          <figcaption className="muted">
            Average of all symptoms logged each day. Days without entries are skipped, not counted as 0.
          </figcaption>
        </figure>
      )}
    </>
  )
}

function TrendTooltip({ active, payload }) {
  if (!active || !payload?.length) return null
  const point = payload[0].payload
  return (
    <div className="chart-tooltip">
      <strong>{formatDay(point.date)}</strong>
      {point.average === null ? (
        <span>No entries</span>
      ) : (
        <span>
          Average {point.average} · {point.count} {point.count === 1 ? 'entry' : 'entries'}
        </span>
      )}
    </div>
  )
}
