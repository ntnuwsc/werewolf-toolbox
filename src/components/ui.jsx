import { useEffect } from 'react';
import { X, ExternalLink } from 'lucide-react';
import { CAMP, CAMP_ORDER, campOf } from '../lib/handbook';

export function Modal({ title, icon, onClose, children, footer, z = 130 }) {
  useEffect(() => {
    if (!onClose) return undefined;
    const esc = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);
  return (
    <div className="modal-bg" style={{ zIndex: z }} role="dialog" aria-modal="true" aria-label={title}>
      <div className="modal">
        <div className="modal-head">
          <h3>{icon}{title}</h3>
          {onClose && <button type="button" className="icon-btn" onClick={onClose} aria-label="關閉"><X size={20} /></button>}
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

// 座位選擇格：夜間行動、決鬥、警徽等都共用
export function SeatGrid({ seats, selected, onPick, tone = '', disabled = () => '', sub = () => '' }) {
  const isOn = (s) => (Array.isArray(selected) ? selected.includes(s) : selected === s);
  return (
    <div className="grid4">
      {seats.map((s) => {
        const why = disabled(s);
        return (
          <button key={s} type="button" disabled={Boolean(why)} aria-pressed={isOn(s)} className={`tile ${isOn(s) ? `on ${tone}` : ''}`} onClick={() => onPick(s)}>
            <span>{s} 號</span>
            {(why || sub(s)) && <span className="sub ellipsis">{why || sub(s)}</span>}
          </button>
        );
      })}
    </div>
  );
}

// 身分清單，依陣營分組；點角色可看技能
export function RoleGroups({ roles, custom, onRole }) {
  const count = {};
  roles.forEach((r) => { count[r] = (count[r] || 0) + 1; });
  return CAMP_ORDER.map((camp) => {
    const list = Object.keys(count).filter((r) => campOf(r, custom) === camp);
    if (!list.length) return null;
    return (
      <div key={camp} className="stack" style={{ gap: '.35rem' }}>
        <div className="row between small bold" style={{ color: CAMP[camp].color }}>
          <span>{CAMP[camp].label}</span><span>{list.reduce((s, r) => s + count[r], 0)} 張</span>
        </div>
        <div className="row wrap" style={{ gap: '.35rem' }}>
          {list.map((r) => (
            <button key={r} type="button" className="chip" style={{ color: CAMP[camp].color }} onClick={() => onRole?.(r)}>
              {r}{count[r] > 1 && ` ×${count[r]}`}
            </button>
          ))}
        </div>
      </div>
    );
  });
}

export const HandbookLink = ({ href, children }) => (
  <a className="btn sm" href={href} target="_blank" rel="noreferrer" style={{ textDecoration: 'none' }}><ExternalLink size={14} />{children}</a>
);

// 技能說明中的【主動：X】標題加粗並換行
export function RoleText({ text }) {
  return (
    <p className="role-text">
      {text.split(/(【[^】]+】)/).filter(Boolean).map((part, i) => (/^【(主動|被動)/.test(part) ? <span key={i}>{i > 0 && '\n'}<b>{part}</b></span> : <span key={i}>{part}</span>))}
    </p>
  );
}
