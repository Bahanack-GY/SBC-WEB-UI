import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { money } from './format';
import { stepLabel } from './revenue';
import type { InvestRevenue } from '../../types/invest';

const PRIMARY = '#115CF6', INK_3 = '#94A3B8', GRID = '#E6E9EF';

/** The area itself. Loaded apart: recharts is heavy and only these screens need it. */
export default function RevenueChart({ data, running }: { data: InvestRevenue; running: boolean }) {
  const key = running ? 'total' : 'amount';
  const short = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', data.step === 'month' ? { month: 'short' } : { day: 'numeric', month: 'short' });
  const compact = (n: number) => n.toLocaleString('fr-FR', { notation: 'compact', maximumFractionDigits: 1 });
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data.points} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis dataKey="at" tickFormatter={short} tickLine={false} axisLine={false} fontSize={11} stroke={INK_3} tick={{ fill: '#475569' }} minTickGap={36} dy={6} />
        <YAxis tickFormatter={compact} tickLine={false} axisLine={false} fontSize={11} width={38} tick={{ fill: '#475569' }} tickCount={4} domain={[0, data.total > 0 ? 'auto' : 1]} />
        <Tooltip
          cursor={{ stroke: INK_3, strokeWidth: 1 }}
          content={({ active, payload }) => {
            const p = active ? (payload?.[0]?.payload as InvestRevenue['points'][number] | undefined) : undefined;
            if (!p) return null;
            return (
              <div className="bg-surface border border-border rounded-tile px-3 py-2 text-xs">
                <p className="text-ink-2">{stepLabel(data, p.at)}</p>
                <p className="text-sm font-bold text-ink tabular-nums">{money(p[key])}</p>
                {running && p.amount > 0 && <p className="text-ink-2 tabular-nums">dont {money(p.amount)} {data.step === 'day' ? 'ce jour' : data.step === 'week' ? 'cette semaine' : 'ce mois'}</p>}
              </div>
            );
          }}
        />
        <Area type="monotone" dataKey={key} stroke={PRIMARY} strokeWidth={2} fill={PRIMARY} fillOpacity={0.12}
          activeDot={{ r: 5, stroke: '#FFFFFF', strokeWidth: 2 }} isAnimationActive={false} />
      </AreaChart>
    </ResponsiveContainer>
  );
}
