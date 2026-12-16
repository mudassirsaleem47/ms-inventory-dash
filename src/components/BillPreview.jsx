// Shows an order's bill as a PDF, with Print and Download.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, LoaderCircle, Printer, X } from 'lucide-react';
import { Button } from './ui.jsx';
import { makeBill } from '../lib/bill.js';
import { toast } from '../lib/toast.js';

export default function BillPreview({ order, payments, onClose }) {
  const [url, setUrl] = useState(null);
  const [error, setError] = useState('');
  const [shown, setShown] = useState(false);
  const frame = useRef(null);
  const fileName = `Bill ${order.orderNo}${order.customer?.name ? ` - ${order.customer.name}` : ''}.pdf`;

  useEffect(() => {
    let alive = true;
    let made = null;
    makeBill(order, payments)
      .then((doc) => {
        made = URL.createObjectURL(doc.output('blob'));
        if (alive) setUrl(made);
      })
      .catch((err) => alive && setError(err.message || 'Could not make the bill'));
    requestAnimationFrame(() => setShown(true));
    return () => { alive = false; if (made) URL.revokeObjectURL(made); };
  }, [order, payments]);

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const download = () => {
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    toast(`${fileName} saved`);
  };
  const print = () => {
    try {
      frame.current.contentWindow.focus();
      frame.current.contentWindow.print();
    } catch {
      window.open(url, '_blank'); // print from the PDF tab instead
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-6" role="dialog" aria-modal="true" aria-label={`Bill ${order.orderNo}`}>
      <div onClick={onClose} className={`absolute inset-0 bg-black/45 backdrop-blur-[2px] transition-opacity duration-200 ${shown ? 'opacity-100' : 'opacity-0'}`} />
      <div className={`glass-edge material-thick relative flex h-full max-h-[94vh] w-full max-w-4xl flex-col overflow-hidden rounded-[26px] transition-[opacity,transform] duration-300 ease-out ${
        shown ? 'scale-100 opacity-100' : 'scale-95 opacity-0'}`}>
        <div className="flex items-center gap-3 border-b border-line px-5 py-3.5">
          <div className="min-w-0 flex-1">
            <h2 className="text-[17px] font-semibold">Bill {order.orderNo}</h2>
            <p className="truncate text-xs text-fg-2">{order.customer?.name} · ready to print or save as PDF</p>
          </div>
          <Button icon={Download} onClick={download} disabled={!url}>Download PDF</Button>
          <Button variant="primary" icon={Printer} onClick={print} disabled={!url}>Print</Button>
          <button type="button" onClick={onClose} aria-label="Close" className="grid size-9 place-items-center rounded-full text-fg-2 hover:bg-raised hover:text-fg">
            <X className="size-4.5" strokeWidth={1.75} />
          </button>
        </div>
        <div className="relative flex-1 bg-[#525659]">
          {url && <iframe ref={frame} src={`${url}#toolbar=1&view=FitH`} title={`Bill ${order.orderNo}`} className="size-full" />}
          {!url && !error && (
            <div className="absolute inset-0 grid place-items-center text-sm text-white/80">
              <span className="flex items-center gap-2"><LoaderCircle className="size-4 animate-spin" /> Making the bill…</span>
            </div>
          )}
          {error && <p className="absolute inset-0 grid place-items-center text-sm text-white">{error}</p>}
        </div>
      </div>
    </div>,
    document.body,
  );
}
