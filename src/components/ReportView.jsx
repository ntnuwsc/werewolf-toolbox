import { useState } from 'react';
import { Copy, Image, Share2 } from 'lucide-react';
import { reportImage, reportText } from '../lib/report';
import { say } from '../lib/store';
import { giveImage } from '../lib/image';

const nightTitle = /^第 \d+ 夜$/;

// 復盤成果：複製文字、存圖片、用手機的分享功能傳出去
export default function ReportView({ blocks, name }) {
  const [night, setNight] = useState(true);
  const hasNight = blocks.some((b) => nightTitle.test(b.title));
  const shown = night ? blocks : blocks.filter((b) => !nightTitle.test(b.title));
  const text = reportText(shown);
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); say('已複製'); } catch { say('這個瀏覽器不能自動複製，請長按下面的文字'); }
  };
  const image = async () => { try { await giveImage(await reportImage(shown), name); } catch (e) { say(e.message); } };
  const share = async () => { try { await navigator.share({ text }); } catch { /* 使用者取消 */ } };
  return (
    <div className="stack">
      <div className="row wrap">
        <button type="button" className="btn primary grow" onClick={copy}><Copy size={16} />複製文字</button>
        <button type="button" className="btn grow" onClick={image}><Image size={16} />圖片</button>
        {navigator.share && <button type="button" className="btn grow" onClick={share}><Share2 size={16} />分享文字</button>}
      </div>
      {hasNight && <label className="check small"><input type="checkbox" checked={night} onChange={(e) => setNight(e.target.checked)} />包含夜晚行動</label>}
      <div className="inset report" tabIndex={0} aria-label="復盤內容">{text}</div>
    </div>
  );
}
