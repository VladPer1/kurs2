export function detectCardBrand(cardNumber) {
  const digits = String(cardNumber || '').replace(/\D/g, '');
  if (digits.startsWith('4')) {
    return { name: 'VISA', badge: 'bg-blue-500/20 text-blue-300 border-blue-500/40' };
  }
  if (/^5[1-5]/.test(digits) || /^2[2-7]/.test(digits)) {
    if (digits.startsWith('220')) {
      return { name: 'МИР', badge: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' };
    }
    return { name: 'Mastercard', badge: 'bg-orange-500/20 text-orange-300 border-orange-500/40' };
  }
  if (digits.startsWith('2')) {
    return { name: 'МИР', badge: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' };
  }
  return { name: 'CARD', badge: 'bg-slate-700/60 text-slate-300 border-slate-600' };
}

export function formatCardNumberInput(value) {
  const digits = String(value || '').replace(/\D/g, '').slice(0, 16);
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

export function formatExpiryInput(value) {
  const digits = String(value || '').replace(/\D/g, '').slice(0, 4);
  if (digits.length >= 3) {
    return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  }
  return digits;
}

export function checkLuhn(cardNumber) {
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

export function validateCardFields({ cardNumber, cardHolder, expMonth, expYear, cvv }) {
  const cleanNumber = String(cardNumber || '').replace(/[\s-]/g, '');
  if (!/^\d{16}$/.test(cleanNumber)) {
    return 'Номер карты должен содержать ровно 16 цифр.';
  }
  if (!checkLuhn(cleanNumber)) {
    return 'Некорректный номер карты (ошибка контрольной суммы Луна).';
  }
  if (!cardHolder || String(cardHolder).trim().length < 2) {
    return 'Введите имя держателя карты (минимум 2 символа).';
  }

  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;
  const month = parseInt(expMonth, 10);
  const year = parseInt(expYear, 10);

  if (isNaN(month) || month < 1 || month > 12) {
    return 'Месяц окончания должен быть от 01 до 12.';
  }
  if (isNaN(year) || year < currentYear || year > currentYear + 20) {
    return `Год окончания должен быть от ${currentYear} до ${currentYear + 20}.`;
  }
  if (year === currentYear && month < currentMonth) {
    return 'Срок действия карты уже истёк.';
  }

  const cleanCvv = String(cvv || '').trim();
  if (!/^\d{3,4}$/.test(cleanCvv)) {
    return 'Введите корректный CVV/CVC код (3–4 цифры).';
  }

  return null;
}
