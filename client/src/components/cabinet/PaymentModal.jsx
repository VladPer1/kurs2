import React, { useState, useEffect } from 'react';
import {
  X,
  Lock,
  CreditCard,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Plus,
  FileText,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { addCard, checkoutPayment } from '../../api/payments.api';
import { formatPrice, getErrorMessage } from '../../utils/formatters';
import ReceiptModal from './ReceiptModal';

function detectCardBrand(cardNumber) {
  const digits = cardNumber.replace(/\D/g, '');
  if (digits.startsWith('4')) return { name: 'VISA', badge: 'bg-blue-500/20 text-blue-300 border-blue-500/40' };
  if (/^5[1-5]/.test(digits) || /^2[2-7]/.test(digits)) {
    if (digits.startsWith('220')) return { name: 'МИР', badge: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' };
    return { name: 'Mastercard', badge: 'bg-orange-500/20 text-orange-300 border-orange-500/40' };
  }
  if (digits.startsWith('2')) return { name: 'МИР', badge: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' };
  return { name: 'CARD', badge: 'bg-slate-700/60 text-slate-300 border-slate-600' };
}

function formatCardNumberInput(value) {
  const digits = value.replace(/\D/g, '').slice(0, 16);
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

function formatExpiryInput(value) {
  const digits = value.replace(/\D/g, '').slice(0, 4);
  if (digits.length >= 3) {
    return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  }
  return digits;
}

function checkLuhn(cardNumber) {
  let sum = 0;
  let alternate = false;
  for (let i = cardNumber.length - 1; i >= 0; i--) {
    let n = parseInt(cardNumber.charAt(i), 10);
    if (alternate) {
      n *= 2;
      if (n > 9) n = (n % 10) + 1;
    }
    sum += n;
    alternate = !alternate;
  }
  return sum % 10 === 0;
}

export default function PaymentModal({ isOpen, enrollment, cards = [], onClose, onSuccess }) {
  const [step, setStep] = useState('method'); // 'method' | 'processing' | '3ds' | 'success'
  const [cardMode, setCardMode] = useState(cards.length > 0 ? 'saved' : 'new'); // 'saved' | 'new'
  const [selectedCardId, setSelectedCardId] = useState('');
  const [savedCvv, setSavedCvv] = useState('');

  const [newCard, setNewCard] = useState({
    card_number: '',
    card_holder: '',
    expiry: '',
    cvv: '',
  });

  const [smsCode, setSmsCode] = useState('');
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [paymentResult, setPaymentResult] = useState(null);
  const [showReceipt, setShowReceipt] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setStep('method');
      setError(null);
      setSavedCvv('');
      setSmsCode('');
      setPaymentResult(null);
      setShowReceipt(false);
      setNewCard({ card_number: '', card_holder: '', expiry: '', cvv: '' });

      if (cards.length > 0) {
        setCardMode('saved');
        const def = cards.find((c) => c.is_default) || cards[0];
        setSelectedCardId(def.id);
      } else {
        setCardMode('new');
        setSelectedCardId('');
      }
    }
  }, [isOpen, cards]);

  if (!isOpen || !enrollment) return null;

  const courseTitle = enrollment.course?.title || 'Курс';
  const price = enrollment.course?.price ?? enrollment.price ?? 0;

  const fillTestCard = () => {
    setNewCard({
      card_number: '4242 4242 4242 4242',
      card_holder: 'IVAN IVANOV',
      expiry: '12/28',
      cvv: '123',
    });
    setError(null);
  };

  const handleProceedTo3DS = (e) => {
    e.preventDefault();
    setError(null);

    if (cardMode === 'saved') {
      if (!selectedCardId) {
        setError('Выберите банковскую карту.');
        return;
      }
      if (!/^\d{3,4}$/.test(savedCvv.trim())) {
        setError('Введите корректный CVV/CVC код (3–4 цифры).');
        return;
      }
    } else {
      const cleanNumber = newCard.card_number.replace(/\s+/g, '');
      if (!/^\d{16}$/.test(cleanNumber)) {
        setError('Номер карты должен содержать 16 цифр.');
        return;
      }
      if (!checkLuhn(cleanNumber)) {
        setError('Некорректный номер карты (ошибка контрольной суммы).');
        return;
      }
      if (newCard.card_holder.trim().length < 2) {
        setError('Введите имя держателя карты.');
        return;
      }
      const expMatch = newCard.expiry.match(/^(\d{2})\/(\d{2})$/);
      if (!expMatch) {
        setError('Укажите срок действия в формате ММ/ГГ.');
        return;
      }
      const month = parseInt(expMatch[1], 10);
      const year = 2000 + parseInt(expMatch[2], 10);
      const currentYear = new Date().getFullYear();
      if (month < 1 || month > 12 || year < currentYear) {
        setError('Проверьте срок действия карты.');
        return;
      }
      if (!/^\d{3,4}$/.test(newCard.cvv.trim())) {
        setError('Введите корректный CVV/CVC код (3–4 цифры).');
        return;
      }
    }

    setStep('processing');
    setTimeout(() => {
      setStep('3ds');
    }, 900);
  };

  const handleConfirm3DS = async (e) => {
    e.preventDefault();
    setError(null);

    const code = smsCode.trim();
    if (!/^\d{4}$/.test(code)) {
      setError('Введите 4-значный код подтверждения из СМС.');
      return;
    }

    if (code === '0000') {
      setError('Операция отклонена банком-эмитентом (недостаточно средств или неверный код).');
      return;
    }

    try {
      setSubmitting(true);
      let cardIdToUse = selectedCardId;
      let usedCardMeta = cards.find((c) => c.id === selectedCardId);

      if (cardMode === 'new') {
        const cleanNumber = newCard.card_number.replace(/\s+/g, '');
        const [mm, yy] = newCard.expiry.split('/');
        const created = await addCard({
          card_number: cleanNumber,
          card_holder: newCard.card_holder.trim().toUpperCase(),
          exp_month: Number(mm),
          exp_year: 2000 + Number(yy),
          cvv: newCard.cvv.trim(),
          is_default: cards.length === 0,
        });
        const cardData = created?.data || created;
        cardIdToUse = cardData.id;
        usedCardMeta = cardData;
      }

      const checkoutRes = await checkoutPayment(enrollment.id, cardIdToUse);
      const data = checkoutRes?.data || checkoutRes;

      setPaymentResult({
        transaction_ref: data.transaction_ref,
        courseTitle: data.course?.title || courseTitle,
        amount: data.amount ?? price,
        paidAt: data.paid_at || new Date().toISOString(),
        receiptSent: Boolean(data.receipt_sent),
        cardLast4: usedCardMeta?.last4 || newCard.card_number.replace(/\s+/g, '').slice(-4),
        cardHolder: usedCardMeta?.card_holder || newCard.card_holder.trim().toUpperCase(),
      });

      setStep('success');
      toast.success('Оплата прошла успешно!');
      if (onSuccess) {
        await onSuccess();
      }
    } catch (err) {
      const msg = getErrorMessage(err);
      setError(msg);
      toast.error(msg);
      if (err.response?.status === 409) {
        setStep('method');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const brand = detectCardBrand(newCard.card_number);
  const activeSavedCard = cards.find((c) => c.id === selectedCardId);
  const maskedLast4 =
    cardMode === 'saved'
      ? activeSavedCard?.last4 || '••••'
      : newCard.card_number.replace(/\s+/g, '').slice(-4) || '••••';

  return (
    <>
      <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 animate-fadeIn">
        <div className="w-full max-w-lg bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden text-slate-100">
          {/* Header */}
          <div className="flex items-center justify-between px-6 py-4 bg-slate-950/70 border-b border-slate-800">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-indigo-600/20 border border-indigo-500/40 flex items-center justify-center">
                <Lock className="w-4 h-4 text-indigo-400" />
              </div>
              <div>
                <div className="text-sm font-bold text-white leading-tight">CoursePay Checkout</div>
                <div className="text-[11px] text-slate-400">Защищённый платёжный шлюз</div>
              </div>
            </div>
            {step !== 'processing' && (
              <button
                type="button"
                onClick={onClose}
                className="text-slate-400 hover:text-white transition-colors"
                aria-label="Закрыть"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>

          {/* Order Summary */}
          <div className="px-6 py-3.5 bg-slate-800/40 border-b border-slate-800 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="text-xs text-slate-400">Оплата курса</div>
              <div className="text-sm font-semibold text-white truncate">{courseTitle}</div>
            </div>
            <div className="text-right shrink-0">
              <div className="text-xs text-slate-400">К оплате</div>
              <div className="text-lg font-bold text-emerald-400">{formatPrice(price)}</div>
            </div>
          </div>

          <div className="p-6">
            {error && (
              <div className="mb-4 p-3 rounded-xl bg-red-950/60 border border-red-800/70 text-red-200 text-sm flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {/* STEP 1: METHOD */}
            {step === 'method' && (
              <form onSubmit={handleProceedTo3DS} className="space-y-5">
                <div className="grid grid-cols-2 gap-2 p-1 bg-slate-950/60 rounded-xl border border-slate-800">
                  <button
                    type="button"
                    disabled={cards.length === 0}
                    onClick={() => {
                      setCardMode('saved');
                      setError(null);
                    }}
                    className={`py-2 px-3 rounded-lg text-xs font-medium transition-colors flex items-center justify-center gap-1.5 ${
                      cardMode === 'saved'
                        ? 'bg-indigo-600 text-white shadow'
                        : 'text-slate-400 hover:text-white disabled:opacity-40 disabled:cursor-not-allowed'
                    }`}
                  >
                    <CreditCard className="w-3.5 h-3.5" />
                    Мои карты ({cards.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCardMode('new');
                      setError(null);
                    }}
                    className={`py-2 px-3 rounded-lg text-xs font-medium transition-colors flex items-center justify-center gap-1.5 ${
                      cardMode === 'new'
                        ? 'bg-indigo-600 text-white shadow'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Новая карта
                  </button>
                </div>

                {cardMode === 'saved' ? (
                  <div className="space-y-4">
                    <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
                      {cards.map((card) => {
                        const isSelected = selectedCardId === card.id;
                        return (
                          <label
                            key={card.id}
                            className={`flex items-center justify-between p-3.5 rounded-xl border cursor-pointer transition-all ${
                              isSelected
                                ? 'bg-indigo-950/40 border-indigo-500 shadow-sm'
                                : 'bg-slate-800/50 border-slate-700/70 hover:border-slate-600'
                            }`}
                          >
                            <div className="flex items-center gap-3">
                              <input
                                type="radio"
                                name="saved_card"
                                checked={isSelected}
                                onChange={() => setSelectedCardId(card.id)}
                                className="accent-indigo-500"
                              />
                              <div>
                                <div className="text-sm font-mono font-semibold text-white">
                                  •••• •••• •••• {card.last4}
                                </div>
                                <div className="text-xs text-slate-400">
                                  {card.card_holder} • {String(card.exp_month).padStart(2, '0')}/{String(card.exp_year).slice(-2)}
                                </div>
                              </div>
                            </div>
                            {card.is_default && (
                              <span className="text-[10px] px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                                Основная
                              </span>
                            )}
                          </label>
                        );
                      })}
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1.5">
                        Подтвердите CVV / CVC код карты
                      </label>
                      <input
                        type="password"
                        inputMode="numeric"
                        maxLength={4}
                        value={savedCvv}
                        onChange={(e) => setSavedCvv(e.target.value.replace(/\D/g, ''))}
                        placeholder="•••"
                        className="w-32 px-3.5 py-2.5 bg-slate-800 border border-slate-700 rounded-xl text-white text-sm font-mono tracking-widest focus:outline-none focus:border-indigo-500"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {/* Interactive Card Preview */}
                    <div className="p-4 rounded-xl bg-gradient-to-br from-slate-800 via-slate-800 to-indigo-950 border border-slate-700 shadow-inner space-y-4">
                      <div className="flex items-center justify-between">
                        <div className="w-9 h-6 rounded bg-amber-400/20 border border-amber-400/40" />
                        <span className={`text-[11px] font-bold px-2 py-0.5 rounded border ${brand.badge}`}>
                          {brand.name}
                        </span>
                      </div>
                      <div className="font-mono text-lg tracking-wider text-white">
                        {newCard.card_number || '•••• •••• •••• ••••'}
                      </div>
                      <div className="flex items-center justify-between text-xs text-slate-300">
                        <span className="uppercase truncate max-w-[180px]">
                          {newCard.card_holder || 'CARD HOLDER'}
                        </span>
                        <span className="font-mono">{newCard.expiry || 'MM/YY'}</span>
                      </div>
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={fillTestCard}
                        className="text-xs text-indigo-400 hover:text-indigo-300 underline underline-offset-2"
                      >
                        Заполнить тестовую карту
                      </button>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">Номер карты</label>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={newCard.card_number}
                        onChange={(e) =>
                          setNewCard((prev) => ({
                            ...prev,
                            card_number: formatCardNumberInput(e.target.value),
                          }))
                        }
                        placeholder="0000 0000 0000 0000"
                        className="w-full px-3.5 py-2.5 bg-slate-800 border border-slate-700 rounded-xl text-white text-sm font-mono focus:outline-none focus:border-indigo-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">Держатель карты</label>
                      <input
                        type="text"
                        value={newCard.card_holder}
                        onChange={(e) =>
                          setNewCard((prev) => ({ ...prev, card_holder: e.target.value.toUpperCase() }))
                        }
                        placeholder="IVAN IVANOV"
                        className="w-full px-3.5 py-2.5 bg-slate-800 border border-slate-700 rounded-xl text-white text-sm uppercase focus:outline-none focus:border-indigo-500"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-300 mb-1">Срок (ММ/ГГ)</label>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={newCard.expiry}
                          onChange={(e) =>
                            setNewCard((prev) => ({ ...prev, expiry: formatExpiryInput(e.target.value) }))
                          }
                          placeholder="12/28"
                          className="w-full px-3.5 py-2.5 bg-slate-800 border border-slate-700 rounded-xl text-white text-sm font-mono focus:outline-none focus:border-indigo-500"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-300 mb-1">CVV / CVC</label>
                        <input
                          type="password"
                          inputMode="numeric"
                          maxLength={4}
                          value={newCard.cvv}
                          onChange={(e) =>
                            setNewCard((prev) => ({ ...prev, cvv: e.target.value.replace(/\D/g, '') }))
                          }
                          placeholder="•••"
                          className="w-full px-3.5 py-2.5 bg-slate-800 border border-slate-700 rounded-xl text-white text-sm font-mono focus:outline-none focus:border-indigo-500"
                        />
                      </div>
                    </div>

                    <p className="text-[11px] text-slate-400">
                      Карта будет автоматически привязана к профилю (данные шифруются по стандарту AES-256-GCM).
                    </p>
                  </div>
                )}

                <button
                  type="submit"
                  className="w-full py-3 px-4 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold rounded-xl text-sm transition-colors shadow-lg shadow-indigo-950/50"
                >
                  Оплатить {formatPrice(price)}
                </button>
              </form>
            )}

            {/* STEP 2: PROCESSING */}
            {step === 'processing' && (
              <div className="py-10 flex flex-col items-center justify-center text-center space-y-4">
                <Loader2 className="w-10 h-10 text-indigo-400 animate-spin" />
                <div>
                  <div className="text-base font-semibold text-white">Соединение с банком-эмитентом...</div>
                  <div className="text-xs text-slate-400 mt-1">Подготовка защищённой проверки 3D-Secure</div>
                </div>
              </div>
            )}

            {/* STEP 3: 3D-SECURE */}
            {step === '3ds' && (
              <form onSubmit={handleConfirm3DS} className="space-y-5">
                <div className="p-4 rounded-xl bg-slate-800/70 border border-slate-700 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-indigo-300 font-semibold text-sm">
                      <ShieldCheck className="w-5 h-5" />
                      <span>3D-Secure Подтверждение</span>
                    </div>
                    <span className="text-xs font-mono text-slate-400">•••• {maskedLast4}</span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Для подтверждения оплаты на сумму <strong className="text-white">{formatPrice(price)}</strong> введите одноразовый код из СМС-сообщения.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">Код из СМС</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={4}
                    autoFocus
                    value={smsCode}
                    onChange={(e) => setSmsCode(e.target.value.replace(/\D/g, ''))}
                    placeholder="1234"
                    className="w-full px-4 py-3 bg-slate-800 border border-slate-700 rounded-xl text-white text-center text-xl font-mono tracking-[0.5em] focus:outline-none focus:border-indigo-500"
                  />
                  <p className="text-[11px] text-slate-400 mt-2 text-center">
                    Тестовый код: <span className="text-indigo-300 font-mono">1234</span> (введите <span className="text-red-300 font-mono">0000</span> для имитации отказа банка)
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => {
                      setError(null);
                      setStep('method');
                    }}
                    className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-300 rounded-xl text-sm font-medium transition-colors"
                  >
                    Назад
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex-1 py-2.5 px-4 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-semibold rounded-xl text-sm transition-colors flex items-center justify-center gap-2"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Обработка...
                      </>
                    ) : (
                      'Подтвердить оплату'
                    )}
                  </button>
                </div>
              </form>
            )}

            {/* STEP 4: SUCCESS */}
            {step === 'success' && paymentResult && (
              <div className="py-4 flex flex-col items-center text-center space-y-4">
                <div className="w-14 h-14 rounded-full bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center">
                  <CheckCircle2 className="w-8 h-8 text-emerald-400" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-white">Оплата прошла успешно!</h3>
                  <p className="text-xs text-slate-400 mt-1">
                    Доступ к курсу «{paymentResult.courseTitle}» активирован.
                  </p>
                </div>

                <div className="w-full p-4 rounded-xl bg-slate-800/60 border border-slate-700/80 text-xs space-y-2 text-left">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Транзакция:</span>
                    <span className="font-mono text-indigo-300">{paymentResult.transaction_ref}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Сумма:</span>
                    <span className="font-semibold text-emerald-400">{formatPrice(paymentResult.amount)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Чек на email:</span>
                    <span className={paymentResult.receiptSent ? 'text-emerald-300' : 'text-slate-300'}>
                      {paymentResult.receiptSent ? 'Отправлен' : 'Сформирован в ЛК'}
                    </span>
                  </div>
                </div>

                <div className="w-full flex items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowReceipt(true)}
                    className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-sm font-medium transition-colors"
                  >
                    <FileText className="w-4 h-4" />
                    Открыть чек
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="flex-1 py-2.5 px-4 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-sm font-semibold transition-colors"
                  >
                    Готово
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <ReceiptModal
        isOpen={showReceipt}
        receipt={paymentResult}
        onClose={() => setShowReceipt(false)}
      />
    </>
  );
}
