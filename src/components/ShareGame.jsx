import { useMemo, useState } from 'react';
import qrcode from 'qrcode-generator';
import { Link, QrCode } from 'lucide-react';
import { Modal } from './ui';
import { say } from '../lib/store';
import { gameLink } from '../lib/share';

// 相機要看得清楚，QR code 固定白底黑點，不跟著主題變
function Qr({ text }) {
  const { n, d } = useMemo(() => {
    const q = qrcode(0, 'L'); q.addData(text); q.make();
    const size = q.getModuleCount(); let path = '';
    for (let r = 0; r < size; r += 1) for (let c = 0; c < size; c += 1) if (q.isDark(r, c)) path += `M${c + 4} ${r + 4}h1v1h-1z`;
    return { n: size + 8, d: path };
  }, [text]);
  return <svg className="qr" viewBox={`0 0 ${n} ${n}`} role="img" aria-label="這一局的 QR code" shapeRendering="crispEdges"><rect width={n} height={n} fill="#fff" /><path d={d} fill="#000" /></svg>;
}

// 上帝結束一局後，讓玩家把這一局記進自己的戰績
export default function ShareGame({ code }) {
  const [open, setOpen] = useState(false);
  if (!code) return null;
  const url = gameLink(code);
  const copy = async () => { try { await navigator.clipboard.writeText(url); say('已複製連結'); } catch { say('這個瀏覽器不能自動複製'); } };
  return (
    <>
      <button type="button" className="btn big" onClick={() => setOpen(true)}><QrCode size={18} />讓玩家掃碼記戰績</button>
      {open && (
        <Modal title="掃碼記戰績" icon={<QrCode size={20} />} onClose={() => setOpen(false)} footer={<button type="button" className="btn primary" onClick={copy}><Link size={16} />複製連結，傳到群組</button>}>
          <Qr text={url} />
          <p>請玩家用手機相機掃描，選自己的號碼，就會記進自己的戰績。</p>
          <p className="muted small">裡面有全場的身分和勝負，沒有名字。不用登入，也不會傳到伺服器。</p>
        </Modal>
      )}
    </>
  );
}
