
import { 
  endOfMonth, 
  eachDayOfInterval, 
  getDay, 
  isSameDay, 
  isWithinInterval,
  format
} from 'date-fns';
import { es } from 'date-fns/locale/es';
import { RecurringExpense, RecurrenceType, WeekDay, PaymentRecord } from './types';

const startOfMonthFixed = (date: Date): Date => {
  return new Date(date.getFullYear(), date.getMonth(), 1);
};

const parseISOFixed = (dateStr: string): Date => {
  return new Date(dateStr);
};

const setDateFixed = (date: Date, day: number): Date => {
  const newDate = new Date(date);
  newDate.setDate(day);
  return newDate;
};

export const generatePaymentInstancesForMonth = (
  expenses: RecurringExpense[], 
  records: PaymentRecord[],
  targetDate: Date
): { expense: RecurringExpense; dueDate: Date; record?: PaymentRecord }[] => {
  const start = startOfMonthFixed(targetDate);
  const end = endOfMonth(targetDate);
  const instances: { expense: RecurringExpense; dueDate: Date; record?: PaymentRecord }[] = [];

  expenses.forEach(expense => {
    const expenseStart = parseISOFixed(expense.startDate);
    const expenseEnd = expense.endDate ? parseISOFixed(expense.endDate) : new Date(2100, 0, 1);
    
    if (expenseStart > end || expenseEnd < start) return;

    if (expense.recurrenceType === RecurrenceType.MONTHLY) {
      let dueDate = setDateFixed(start, expense.recurrenceValue);
      if (dueDate > end) dueDate = end;

      if (isWithinInterval(dueDate, { start: expenseStart, end: expenseEnd })) {
        const record = records.find(r => r.expenseId === expense.id && isSameDay(parseISOFixed(r.dueDate), dueDate));
        instances.push({ 
          expense, 
          dueDate: record?.overrideDueDate ? parseISOFixed(record.overrideDueDate) : dueDate, 
          record 
        });
      }
    } else {
      const days = eachDayOfInterval({ start, end });
      days.forEach(day => {
        if (getDay(day) === expense.recurrenceValue) {
          if (isWithinInterval(day, { start: expenseStart, end: expenseEnd })) {
            const record = records.find(r => r.expenseId === expense.id && isSameDay(parseISOFixed(r.dueDate), day));
            instances.push({ 
              expense, 
              dueDate: record?.overrideDueDate ? parseISOFixed(record.overrideDueDate) : day, 
              record 
            });
          }
        }
      });
    }
  });

  return instances.sort((a, b) => a.dueDate.getTime() - b.dueDate.getTime());
};

export const formatCurrency = (amount: number) => {
  return new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(amount);
};

export const generateWhatsAppMessage = (selectedPayments: { expense: RecurringExpense; record?: PaymentRecord }[]) => {
  const dateStr = format(new Date(), "d 'de' MMMM, yyyy", { locale: es });
  let message = `*📋 LISTA DE PAGOS PARA REALIZAR HOY*\n`;
  message += `_Generado el: ${format(new Date(), "dd/MM/yyyy HH:mm")}_\n\n`;
  let total = 0;

  selectedPayments.forEach((p, i) => {
    const amount = p.record?.overrideAmount ?? p.expense.amount;
    total += amount;
    message += `${i + 1}. *${p.expense.concept.toUpperCase()}*\n`;
    message += `◆ Monto: ${formatCurrency(amount)}\n`;
    message += `◆ Banco: ${p.expense.bank}\n`;
    message += `◆ Cuenta: \`${p.expense.accountNumber}\`\n\n`;
  });

  message += `*TOTAL A DEPOSITAR:* ${formatCurrency(total)}\n`;
  message += "_Por favor confirmar una vez realizado cada depósito._";

  return encodeURIComponent(message);
};
