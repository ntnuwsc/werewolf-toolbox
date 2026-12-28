import { useState } from 'react';
import { Sheet } from 'lucide-react';
import { Modal } from './ui';
import { say, set, useStore, ask } from '../lib/store';
import { connect, validUrl } from '../lib/sheet';

export default function SheetModal({ onClose }) {
  const sheet = useStore('sheet');
  const [url, setUrl] = useState(sheet.url);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const link = url.trim();
  const test = async () => {
    setBusy(true); setError('');
    try { const n = await connect(link); say(`已連上試算表，名冊有 ${n} 人`); onClose(); } catch (e) { setError(`連不上：${e.message}。請確認網址，以及部署時的存取權是「所有人」。`); }
    setBusy(false);
  };
  return (
    <Modal title="社團試算表" icon={<Sheet size={20} />} onClose={onClose}
      footer={<>{sheet.url && <button type="button" className="btn danger" onClick={async () => { if (await ask('這台裝置不再連接試算表？試算表的資料不會被刪除。')) { set({ sheet: { ...sheet, url: '', roster: [] } }); setUrl(''); } }}>中斷連接</button>}<button type="button" className="btn primary" disabled={busy || !validUrl(link)} onClick={test}>{busy ? '連線中…' : '測試並儲存'}</button></>}>
      <p className="small">貼上社團試算表的寫入網址，結束對局後會自動存進去。每台法官用的裝置設定一次。</p>
      <label className="stack"><span className="bold">寫入網址</span><input className="field" type="password" autoComplete="off" placeholder="https://script.google.com/macros/s/…/exec" value={url} onChange={(e) => { setUrl(e.target.value); setError(''); }} /></label>
      {link && !validUrl(link) && <p className="warn small">網址要以 https://script.google.com/macros/s/ 開頭，/exec 結尾。</p>}
      {error && <p className="danger small bold">{error}</p>}
      <label className="check small"><input type="checkbox" checked={sheet.auto} onChange={(e) => set({ sheet: { ...sheet, auto: e.target.checked } })} />結束對局時自動存</label>
      <p className="muted small">有這個網址的人就能寫入試算表，請只給法官，不要公開。</p>
    </Modal>
  );
}
