import { CAMP } from '../lib/handbook';
import { cellOf } from '../lib/table';

function Cell({ c, head = false }) {
  const d = cellOf(c);
  const Tag = head ? 'th' : 'td';
  return <Tag rowSpan={d.span} scope={head ? 'col' : undefined} className={[d.hit && 'hit', d.left && 'left', d.dim && 'dim'].filter(Boolean).join(' ') || undefined} style={d.camp ? { color: CAMP[d.camp].color, fontWeight: 700 } : undefined}>{d.t}{d.sub && <small>{d.sub}</small>}</Tag>;
}

// 表格復盤的畫面
export default function RecapTable({ data, night }) {
  return (
    <div className="stack recap">
      <p><b>{data.board}</b><br /><span className="muted small">{data.line}</span></p>
      {data.tables.filter((t) => night || !t.night).map((t) => (
        <div key={t.title + t.head.join()}>
          <p><b>{t.title}</b>{t.note && <><br /><span className="muted small">{t.note}</span></>}</p>
          <table aria-label={t.title}>
            <colgroup>{t.widths.map((w, i) => <col key={i} style={{ width: `${w}%` }} />)}</colgroup>
            <thead><tr>{t.head.map((h) => <Cell key={h} c={h} head />)}</tr></thead>
            <tbody>{t.rows.map((r, i) => <tr key={i}>{r.map((c, k) => c !== null && <Cell key={k} c={c} />)}</tr>)}</tbody>
          </table>
        </div>
      ))}
    </div>
  );
}
