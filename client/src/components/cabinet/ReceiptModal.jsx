import React from 'react';
import { X, Printer, CheckCircle2, FileText } from 'lucide-react';
import { formatPrice, formatDate } from '../../utils/formatters';

export default function ReceiptModal({ isOpen, receipt, onClose }) {
  if (!isOpen || !receipt) return null;

  const {
    transaction_ref,
    courseTitle,
    amount,
    paidAt,
    cardLast4,
    cardHolder,
    status = 'succeeded',
  } = receipt;

  const formattedDateTime = paidAt
    ? new Date(paidAt).toLocaleString('ru-RU', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : formatDate(new Date().toISOString());

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 overflow-y-auto animate-fadeIn">
      <div className="w-full max-w-md max-h-[90vh] my-auto flex flex-col bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden text-slate-100">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-950/50 shrink-0">
          <div className="flex items-center gap-2 text-white font-semibold">
            <FileText className="w-5 h-5 text-indigo-400" />
            <span>Электронный чек</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white transition-colors"
            aria-label="Закрыть"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 overflow-y-auto flex-1 min-h-0">
          <div className="flex flex-col items-center text-center space-y-2 pb-4 border-b border-dashed border-slate-700">
            <div className="w-12 h-12 rounded-full bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center">
              <CheckCircle2 className="w-7 h-7 text-emerald-400" />
            </div>
            <div className="text-xs uppercase tracking-wider text-slate-400">
              {status === 'succeeded' || status === 'completed' ? 'Платёж выполнен' : 'Статус платежа'}
            </div>
            <div className="text-2xl font-bold text-white">{formatPrice(amount)}</div>
          </div>

          <div className="space-y-3 text-sm">
            <div className="flex justify-between gap-4">
              <span className="text-slate-400">Номер транзакции</span>
              <span className="font-mono text-indigo-300 text-right break-all">{transaction_ref}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-slate-400">Дата и время</span>
              <span className="text-slate-200 text-right">{formattedDateTime}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-slate-400">Назначение</span>
              <span className="text-white font-medium text-right">{courseTitle}</span>
            </div>
            {cardLast4 && (
              <div className="flex justify-between gap-4">
                <span className="text-slate-400">Способ оплаты</span>
                <span className="text-slate-200 text-right">
                  Карта •••• {cardLast4}
                  {cardHolder ? ` (${cardHolder})` : ''}
                </span>
              </div>
            )}
            <div className="flex justify-between gap-4">
              <span className="text-slate-400">Получатель</span>
              <span className="text-slate-200 text-right">Платформа онлайн-курсов</span>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-800 flex items-center gap-3">
            <button
              type="button"
              onClick={handlePrint}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-sm font-medium transition-colors"
            >
              <Printer className="w-4 h-4" />
              Распечатать
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-sm font-medium transition-colors"
            >
              Закрыть
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
