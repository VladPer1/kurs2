import React, { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { getMyEnrollments, cancelEnrollment } from '../../api/enrollments.api';
import { getCards } from '../../api/payments.api';
import { formatPrice, formatDate, getErrorMessage } from '../../utils/formatters';
import ConfirmModal from '../ui/ConfirmModal';
import PaymentModal from './PaymentModal';

export default function EnrollmentsTab() {
  const [enrollments, setEnrollments] = useState([]);
  const [cards, setCards] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [paymentEnrollment, setPaymentEnrollment] = useState(null);

  const loadData = async (silent = false) => {
    try {
      if (!silent) {
        setLoading(true);
      }
      setError(null);
      const [enrollRes, cardsRes] = await Promise.all([
        getMyEnrollments(),
        getCards(),
      ]);
      const enrs = Array.isArray(enrollRes) ? enrollRes : enrollRes?.data || enrollRes?.enrollments || [];
      const crds = Array.isArray(cardsRes) ? cardsRes : cardsRes?.data || [];
      setEnrollments(enrs);
      setCards(crds);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const [enrollmentToCancel, setEnrollmentToCancel] = useState(null);
  const [refundNotice, setRefundNotice] = useState(null);

  const handleCancel = (enrollment) => {
    setEnrollmentToCancel(enrollment);
  };

  const confirmCancelEnrollment = async () => {
    const target = enrollmentToCancel;
    setEnrollmentToCancel(null);
    if (!target) return;

    const wasPaid = target.status === 'confirmed';
    const courseTitle = target.course?.title || 'Курс';
    const amount = target.course?.price ?? target.price;

    try {
      setActionLoading(true);
      setError(null);
      setSuccess(null);
      const res = await cancelEnrollment(target.id);
      if (wasPaid || res?.refund_initiated) {
        setRefundNotice({ courseTitle, amount });
        toast.success('Запись отменена, возврат средств инициирован');
      } else {
        toast.success('Запись отменена');
      }
      await loadData(true);
    } catch (err) {
      const errMsg = getErrorMessage(err);
      setError(errMsg);
      toast.error(errMsg);
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return <div className="text-slate-400 text-sm p-4">Загрузка записей...</div>;
  }

  return (
    <div className="space-y-6">
      <h2 className="text-xl font-bold text-white">Мои записи и оплата</h2>
      {error && <div className="p-3 bg-red-900/50 text-red-200 rounded text-sm">{error}</div>}
      {success && <div className="p-3 bg-emerald-900/50 text-emerald-200 rounded text-sm">{success}</div>}

      {enrollments.length === 0 ? (
        <div className="bg-slate-900 p-6 rounded-xl border border-slate-800 text-slate-400 text-sm">
          У вас пока нет записей на курсы.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {enrollments.map((enr) => {
            const isPending = enr.status === 'pending_payment';
            const isConfirmed = enr.status === 'confirmed';
            const hasStarted = enr.course?.start_date
              ? new Date(enr.course.start_date) <= new Date()
              : false;
            const canCancel = isPending || (isConfirmed && !hasStarted);
            const courseTitle = enr.course?.title || 'Курс';
            const price = enr.course?.price ?? enr.price;
            const date = formatDate(enr.created_at || enr.createdAt);
            const startDate = enr.course?.start_date ? formatDate(enr.course.start_date) : null;

            return (
              <div key={enr.id} className="bg-slate-900 p-6 rounded-xl border border-slate-800 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div className="space-y-1">
                  <h3 className="text-lg font-semibold text-white">{courseTitle}</h3>
                  <div className="flex flex-wrap items-center gap-3 text-sm">
                    <span className="text-emerald-400 font-medium">{formatPrice(price)}</span>
                    <span className="text-slate-400">•</span>
                    <span className="text-slate-300">Запись: {date}</span>
                    {startDate && (
                      <>
                        <span className="text-slate-400">•</span>
                        <span className="text-slate-300">Старт: {startDate}</span>
                      </>
                    )}
                    <span className="text-slate-400">•</span>
                    <span className={`px-2 py-0.5 rounded text-xs font-medium ${
                      enr.status === 'confirmed' ? 'bg-emerald-900/50 text-emerald-300 border border-emerald-700' :
                      enr.status === 'pending_payment' ? 'bg-amber-900/50 text-amber-300 border border-amber-700' :
                      'bg-slate-800 text-slate-300'
                    }`}>
                      {enr.status === 'confirmed' ? 'Подтверждено (Оплачено)' :
                       enr.status === 'pending_payment' ? 'Ожидает оплаты' :
                       enr.status === 'cancelled' ? 'Отменено' : enr.status}
                    </span>
                  </div>
                </div>

                {(isPending || canCancel) && (
                  <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
                    {isPending && (
                      <button
                        onClick={() => setPaymentEnrollment(enr)}
                        disabled={actionLoading}
                        className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-sm rounded font-medium transition-colors"
                      >
                        Оплатить
                      </button>
                    )}

                    {canCancel && (
                      <button
                        onClick={() => handleCancel(enr)}
                        disabled={actionLoading}
                        className="px-4 py-2 bg-red-600/80 hover:bg-red-600 disabled:opacity-50 text-white text-sm rounded font-medium transition-colors"
                      >
                        Отменить
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
      <ConfirmModal
        isOpen={enrollmentToCancel !== null}
        title="Отмена записи"
        message={
          enrollmentToCancel?.status === 'confirmed'
            ? `Вы точно уверены, что хотите отменить оплаченную запись на курс «${enrollmentToCancel.course?.title || 'Курс'}»? Доступ к курсу будет закрыт.`
            : `Вы точно уверены, что хотите отменить запись на курс «${enrollmentToCancel?.course?.title || 'Курс'}»?`
        }
        onConfirm={confirmCancelEnrollment}
        onCancel={() => setEnrollmentToCancel(null)}
      />
      {refundNotice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-fadeIn">
          <div className="w-full max-w-md bg-slate-900 border border-slate-700 rounded-2xl p-6 shadow-2xl text-slate-100 space-y-4">
            <h3 className="text-lg font-bold text-white">Запись отменена — возврат средств</h3>
            <p className="text-sm text-slate-300 leading-relaxed">
              Оплаченная запись на курс «<strong className="text-white">{refundNotice.courseTitle}</strong>»
              {refundNotice.amount !== undefined && ` (${formatPrice(refundNotice.amount)})`} отменена.
              Средства будут возвращены на карту, с которой производилась оплата. Точный срок зачисления зависит от вашего банка и обычно составляет от 3 до 10 рабочих дней.
            </p>
            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setRefundNotice(null)}
                className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-medium rounded-xl text-sm transition-colors"
              >
                Понятно
              </button>
            </div>
          </div>
        </div>
      )}
      <PaymentModal
        isOpen={paymentEnrollment !== null}
        enrollment={paymentEnrollment}
        cards={cards}
        onClose={() => setPaymentEnrollment(null)}
        onSuccess={() => loadData(true)}
      />
    </div>
  );
}

