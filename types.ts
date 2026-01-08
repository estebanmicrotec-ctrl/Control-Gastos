
export enum RecurrenceType {
  WEEKLY = 'WEEKLY',
  MONTHLY = 'MONTHLY'
}

export enum WeekDay {
  MONDAY = 1,
  TUESDAY = 2,
  WEDNESDAY = 3,
  THURSDAY = 4,
  FRIDAY = 5,
  SATURDAY = 6,
  SUNDAY = 0
}

export interface RecurringExpense {
  id: string;
  concept: string;
  amount: number;
  bank: string;
  accountNumber: string;
  recurrenceType: RecurrenceType;
  recurrenceValue: number; // For Monthly: 1-31. For Weekly: 0-6 (WeekDay)
  startDate: string; // ISO String
  endDate?: string; // ISO String (optional)
  createdAt: string;
}

export interface PaymentRecord {
  id: string;
  expenseId: string;
  dueDate: string; // ISO String (the specific date this payment was due)
  status: 'PENDING' | 'PAID';
  paidDate?: string;
  receiptBase64?: string;
  receiptName?: string;
  // Overrides for specific instances
  overrideAmount?: number;
  overrideDueDate?: string;
}

export interface MonthSummary {
  totalDue: number;
  totalPaid: number;
  pendingCount: number;
}
