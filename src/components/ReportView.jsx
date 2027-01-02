import { useState } from 'react';
import { Copy, Image, Share2 } from 'lucide-react';
import { reportImage, reportText } from '../lib/report';
import { tableImage, tableText } from '../lib/table';
import { say, set, useStore } from '../lib/store';
import { giveImage } from '../lib/image';
import RecapTable from './RecapTable';

const nightTitle = /^第 \d+ 夜$/;

// 復盤成果：文字或表格，可以複製、存圖片、用手機的分享功能傳出去
export default function ReportView({ blocks, table, name }) {
  const prefs = useStore('prefs');
  const [night, setNight] = useState(true);
  const asTable = prefs.recap === 'table';
  const grid = asTable && table;
  const hasNight = grid ? table.tables.some((t) => t.night) : blocks.some((b) => nightTitle.test(b.title));
  const shown = night ? blocks : blocks.filter((b) => !nightTitle.test(b.title));
  const text = reportText(shown);
  const copy = async () => {
    try { await navigator.clipboard.writeText(grid ? tableText(table, night) : text); say(grid ? '已複製，可以貼進試算表' : '已複製'); } catch { say(grid ? '這個瀏覽器不能自動複製，請改用圖片' : '這個瀏覽器不能自動複製，請長按下面的文字'); }
  };
  const image = async () => { try { await giveImage(await (grid ? tableImage(table, night) : reportImage(shown)), name); } catch (e) { say(e.message); } };
  const share = async () => { try { await navigator.share({ text }); } catch { /* 使用者取消 */ } };
  return (
    <div className="stack">
      <div className="row" role="group" aria-label="復盤的樣子">{[['text', '文字'], ['table', '表格']].map(([k, l]) => <button key={k} type="button" aria-pressed={(k === 'table') === asTable} className={`btn sm grow ${(k === 'table') === asTable ? 'on' : ''}`} onClick={() => set({ prefs: { ...prefs, recap: k } })}>{l}</button>)}</div>
      {asTable && !table ? <p className="inset small">這一局是舊版記的，只有文字復盤。請按上面的「文字」。</p> : (
        <>
          <div className="row wrap">
            <button type="button" className="btn primary grow" onClick={copy}><Copy size={16} />{grid ? '複製表格' : '複製文字'}</button>
            <button type="button" className="btn grow" onClick={image}><Image size={16} />圖片</button>
            {!grid && navigator.share && <button type="button" className="btn grow" onClick={share}><Share2 size={16} />分享文字</button>}
          </div>
          {hasNight && <label className="check small"><input type="checkbox" checked={night} onChange={(e) => setNight(e.target.checked)} />包含夜晚行動</label>}
          {grid ? <RecapTable data={table} night={night} /> : <div className="inset report" tabIndex={0} aria-label="復盤內容">{text}</div>}
        </>
      )}
    </div>
  );
}
