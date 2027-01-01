import React, { useState } from 'react';
import { CarTaxiFront, Check, Copy, HelpCircle, X } from 'lucide-react';

interface TaxiCardModalProps {
  nameZh: string;
  nameKo: string;
  nameEn: string;
  subNoteZh?: string;
  subNoteKo?: string;
  isStation: boolean;
  onClose: () => void;
}

export const TaxiCardModal: React.FC<TaxiCardModalProps> = ({
  nameZh,
  nameKo,
  nameEn,
  subNoteZh,
  subNoteKo,
  onClose,
}) => {
  const [mode, setMode] = useState<'taxi' | 'ask'>('taxi');
  const [copied, setCopied] = useState(false);

  const phraseKo =
    mode === 'taxi'
      ? `기사님, 「${nameKo}」으로 가주세요.`
      : `실례합니다, 「${nameKo}」은(는) 어디로 가나요?`;

  const phraseZh =
    mode === 'taxi'
      ? `司機先生，請載我到「${nameZh}」。`
      : `唔好意思，請問去「${nameZh}」點行？`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(nameKo);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = nameKo;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="taxi-modal-backdrop" role="dialog" aria-modal="true" aria-label="韓文大字問路卡">
      <div className="taxi-modal-card">
        <div className="taxi-modal-top">
          <div className="taxi-mode-switch">
            <button
              type="button"
              className={mode === 'taxi' ? 'is-active' : ''}
              onClick={() => setMode('taxi')}
            >
              <CarTaxiFront size={16} /> 畀的士司機睇
            </button>
            <button
              type="button"
              className={mode === 'ask' ? 'is-active' : ''}
              onClick={() => setMode('ask')}
            >
              <HelpCircle size={16} /> 問路用
            </button>
          </div>
          <button type="button" className="taxi-close-btn" onClick={onClose} aria-label="關閉大字卡">
            <X size={20} />
          </button>
        </div>

        <div className="taxi-body">
          <div className="taxi-polite-lead">
            {mode === 'taxi' ? '기사님, 여기로 가주세요' : '실례합니다, 길 좀 여쭤볼게요'}
          </div>
          <div className="taxi-giant-ko">{nameKo}</div>
          <div className="taxi-sub-zh">
            {nameZh}
            {nameEn && nameEn !== nameKo ? ` · ${nameEn}` : ''}
          </div>

          <div className="taxi-sentence-box">
            <div className="ts-ko">{phraseKo}</div>
            <div className="ts-zh">{phraseZh}</div>
          </div>

          {(subNoteKo || subNoteZh) && (
            <div className="taxi-extra-note">
              {subNoteKo && <div>{subNoteKo}</div>}
              {subNoteZh && <small>{subNoteZh}</small>}
            </div>
          )}
        </div>

        <div className="taxi-footer">
          <button type="button" className="taxi-copy-btn" onClick={handleCopy}>
            {copied ? <Check size={16} /> : <Copy size={16} />}
            <span>{copied ? `已複製「${nameKo}」` : '複製韓文地名'}</span>
          </button>
          <span className="taxi-hint">提示：把手機螢幕亮度調高，直接出示給司機即可</span>
        </div>
      </div>
    </div>
  );
};
