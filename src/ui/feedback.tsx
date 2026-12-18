import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { CloseIcon } from './icons.tsx';

type ConfirmOpts = { title: string; message?: string; confirmLabel?: string; danger?: boolean };

const ToastCtx = createContext<(m: string) => void>(() => undefined);
const ConfirmCtx = createContext<(o: ConfirmOpts) => Promise<boolean>>(async () => false);

export const useToast = () => useContext(ToastCtx);
export const useConfirm = () => useContext(ConfirmCtx);

export function Modal(props: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === 'Escape' && props.onClose();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [props]);
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && props.onClose()}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={props.title}>
        <div className="sheet-head">
          <h2 style={{ fontSize: '1.15rem' }}>{props.title}</h2>
          <button className="icon-btn" onClick={props.onClose} aria-label="إغلاق">
            <CloseIcon />
          </button>
        </div>
        <div className="sheet-body">{props.children}</div>
        {props.footer && <div className="sheet-foot">{props.footer}</div>}
      </div>
    </div>
  );
}

export function Feedback({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [ask, setAsk] = useState<(ConfirmOpts & { resolve: (v: boolean) => void }) | null>(null);

  const show = useCallback((m: string) => {
    setToast(m);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(null), 2600);
  }, []);

  const confirm = useCallback((o: ConfirmOpts) => new Promise<boolean>((resolve) => setAsk({ ...o, resolve })), []);
  const close = (v: boolean) => {
    ask?.resolve(v);
    setAsk(null);
  };

  return (
    <ToastCtx.Provider value={show}>
      <ConfirmCtx.Provider value={confirm}>
        {children}
        {toast && <div className="toast" role="status">{toast}</div>}
        {ask && (
          <Modal
            title={ask.title}
            onClose={() => close(false)}
            footer={
              <>
                <button className="btn" onClick={() => close(false)}>إلغاء</button>
                <button className={`btn ${ask.danger ? 'danger' : 'primary'}`} onClick={() => close(true)}>
                  {ask.confirmLabel ?? 'تأكيد'}
                </button>
              </>
            }
          >
            {ask.message && <p style={{ margin: '4px 0 12px' }}>{ask.message}</p>}
          </Modal>
        )}
      </ConfirmCtx.Provider>
    </ToastCtx.Provider>
  );
}
