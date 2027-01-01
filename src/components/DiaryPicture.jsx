import { useEffect, useState } from 'react';
import { Image, Share2 } from 'lucide-react';
import { Modal } from './ui';
import { diaryImage } from '../lib/diaryImage';
import { giveImage } from '../lib/image';
import { useStore } from '../lib/store';

// 戰績圖：先預覽，再分享或下載。內容跟著目前的篩選
export default function DiaryPicture({ stats, title, onClose }) {
  const theme = useStore('theme');
  const [pic, setPic] = useState(null);
  const [bad, setBad] = useState(false);
  useEffect(() => {
    let url = null; let gone = false;
    diaryImage(stats, title).then((blob) => { if (gone) return; url = URL.createObjectURL(blob); setPic({ blob, url }); }).catch(() => setBad(true));
    return () => { gone = true; if (url) URL.revokeObjectURL(url); };
  }, [theme, title]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Modal title="戰績圖" icon={<Image size={20} />} onClose={onClose} footer={<button type="button" className="btn primary" disabled={!pic} onClick={() => giveImage(pic.blob, '狼人殺戰績')}><Share2 size={16} />分享或下載</button>}>
      {bad ? <p className="warn">這個瀏覽器畫不出圖片，請改用 Chrome 或 Safari。</p> : pic ? <img className="picture" src={pic.url} alt={`戰績圖：${title}`} /> : <p className="muted">正在畫圖…</p>}
      <p className="muted small">顏色跟著目前的主題，內容跟著目前的篩選。圖上沒有名字和備註。</p>
    </Modal>
  );
}
