
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { RecurringExpense, PaymentRecord, RecurrenceType } from './types';
import { generatePaymentInstancesForMonth, formatCurrency, generateWhatsAppMessage } from './utils';
import ExpenseForm from './components/ExpenseForm';
import PaymentCard from './components/PaymentCard';
import { 
  Calendar as CalendarIcon, 
  Settings, 
  LayoutDashboard, 
  ChevronLeft, 
  ChevronRight, 
  Plus, 
  ArrowUpRight, 
  ArrowDownRight,
  TrendingUp,
  Wallet,
  CalendarCheck,
  Trash2,
  CheckSquare,
  X,
  MessageCircle,
  Download,
  Edit2,
  FileText,
  FileSpreadsheet,
  DownloadCloud,
  UploadCloud,
  Database,
  CreditCard
} from 'lucide-react';
import { format, addMonths, isWithinInterval } from 'date-fns';
import { es } from 'date-fns/locale/es';

const startOfDay = (date: Date) => {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
};

const endOfDay = (date: Date) => {
  const d = new Date(date);
  d.setHours(23, 59, 59, 999);
  return d;
};

const App: React.FC = () => {
  const [view, setView] = useState<'dashboard' | 'settings' | 'add' | 'reports'>('dashboard');
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [expenses, setExpenses] = useState<RecurringExpense[]>([]);
  const [records, setRecords] = useState<PaymentRecord[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [editingExpense, setEditingExpense] = useState<RecurringExpense | null>(null);

  // Report filters
  const [reportStartDate, setReportStartDate] = useState(format(addMonths(new Date(), -1), 'yyyy-MM-dd'));
  const [reportEndDate, setReportEndDate] = useState(format(new Date(), 'yyyy-MM-dd'));

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const savedExpenses = localStorage.getItem('gastoFlow_expenses');
    const savedRecords = localStorage.getItem('gastoFlow_records');
    if (savedExpenses) setExpenses(JSON.parse(savedExpenses));
    if (savedRecords) setRecords(JSON.parse(savedRecords));
  }, []);

  useEffect(() => {
    localStorage.setItem('gastoFlow_expenses', JSON.stringify(expenses));
    localStorage.setItem('gastoFlow_records', JSON.stringify(records));
  }, [expenses, records]);

  const instances = useMemo(() => {
    return generatePaymentInstancesForMonth(expenses, records, currentMonth);
  }, [expenses, records, currentMonth]);

  const stats = useMemo(() => {
    const totalDue = instances.reduce((acc, curr) => acc + (curr.record?.overrideAmount ?? curr.expense.amount), 0);
    const totalPaid = instances.filter(i => i.record?.status === 'PAID')
                              .reduce((acc, curr) => acc + (curr.record?.overrideAmount ?? curr.expense.amount), 0);
    return { totalDue, totalPaid };
  }, [instances]);

  const filteredReports = useMemo(() => {
    const start = startOfDay(new Date(reportStartDate));
    const end = endOfDay(new Date(reportEndDate));

    return records
      .filter(r => r.status === 'PAID' && r.paidDate)
      .filter(r => {
        const pDate = new Date(r.paidDate!);
        return isWithinInterval(pDate, { start, end });
      })
      .map(r => {
        const expense = expenses.find(e => e.id === r.expenseId);
        return {
          ...r,
          concept: expense?.concept || 'Gasto eliminado',
          originalAmount: expense?.amount || 0
        };
      })
      .sort((a, b) => new Date(b.paidDate!).getTime() - new Date(a.paidDate!).getTime());
  }, [records, expenses, reportStartDate, reportEndDate]);

  const reportTotal = useMemo(() => {
    return filteredReports.reduce((acc, curr) => acc + (curr.overrideAmount ?? curr.originalAmount), 0);
  }, [filteredReports]);

  // --- Local Backup Functions ---
  const handleExportBackup = () => {
    const data = {
      expenses,
      records,
      exportedAt: new Date().toISOString(),
      appName: 'GastoFlow'
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `GastoFlow_Backup_${format(new Date(), 'yyyy-MM-dd')}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleExportBankAccounts = () => {
    if (expenses.length === 0) return alert('No hay cuentas registradas para exportar.');

    // Get unique accounts
    const uniqueAccounts = expenses.reduce((acc: any[], current) => {
      const exists = acc.find(item => item.bank === current.bank && item.accountNumber === current.accountNumber);
      if (!exists) acc.push({ bank: current.bank, accountNumber: current.accountNumber, concept: current.concept });
      return acc;
    }, []);

    const dateStr = format(new Date(), "d 'de' MMMM, yyyy", { locale: es });
    let textContent = `LISTADO DE CUENTAS BANCARIAS - GASTOFLOW\n`;
    textContent += `Generado el: ${dateStr}\n`;
    textContent += `------------------------------------------\n\n`;

    uniqueAccounts.forEach((acc, index) => {
      textContent += `${index + 1}. CONCEPTO: ${acc.concept}\n`;
      textContent += `   BANCO: ${acc.bank}\n`;
      textContent += `   CUENTA: ${acc.accountNumber}\n`;
      textContent += `------------------------------------------\n`;
    });

    const blob = new Blob([textContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Cuentas_Bancarias_${format(new Date(), 'yyyy-MM-dd')}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleImportBackup = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const content = e.target?.result as string;
        const data = JSON.parse(content);
        
        if (data.expenses && data.records) {
          if (confirm('¿Estás seguro? Los datos actuales serán reemplazados por los del respaldo.')) {
            setExpenses(data.expenses);
            setRecords(data.records);
            alert('¡Datos restaurados con éxito!');
            setView('dashboard');
          }
        } else {
          alert('El archivo no parece ser un respaldo válido de GastoFlow.');
        }
      } catch (err) {
        alert('Error al leer el archivo de respaldo.');
      }
    };
    reader.readAsText(file);
    // Reset input
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const exportToExcel = () => {
    const headers = ["Fecha de Pago", "Concepto", "Monto", "Fecha Vencimiento"];
    const rows = filteredReports.map(r => [
      format(new Date(r.paidDate!), 'dd/MM/yyyy HH:mm'),
      r.concept,
      (r.overrideAmount ?? r.originalAmount).toFixed(2),
      format(new Date(r.dueDate), 'dd/MM/yyyy')
    ]);
    
    const csvContent = "\uFEFF" + [headers.join(","), ...rows.map(row => row.join(","))].join("\n");
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `Reporte_Gastos_${reportStartDate}_a_${reportEndDate}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const toggleSelect = (id: string) => {
    setSelectedIds(prev => prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]);
  };

  const handleUpdateRecord = (expenseId: string, originalDueDate: string, updates: Partial<PaymentRecord>) => {
    setRecords(prev => {
      const index = prev.findIndex(r => r.expenseId === expenseId && r.dueDate === originalDueDate);
      if (index > -1) {
        const newRecords = [...prev];
        newRecords[index] = { ...newRecords[index], ...updates };
        return newRecords;
      }
      return [...prev, {
        id: crypto.randomUUID(),
        expenseId,
        dueDate: originalDueDate,
        status: 'PENDING',
        ...updates
      } as PaymentRecord];
    });
  };

  const handlePay = async (expenseId: string, dueDate: string, file: File) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const base64 = reader.result as string;
      const index = records.findIndex(r => r.expenseId === expenseId && r.dueDate === dueDate);
      
      const recordBase = {
        expenseId,
        dueDate,
        status: 'PAID' as const,
        paidDate: new Date().toISOString(),
        receiptBase64: base64,
        receiptName: file.name
      };

      if (index > -1) {
        const newRecords = [...records];
        newRecords[index] = { ...newRecords[index], ...recordBase };
        setRecords(newRecords);
      } else {
        setRecords([...records, { id: crypto.randomUUID(), ...recordBase }]);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleDeleteRecord = (recordId: string) => {
    setRecords(records.filter(r => r.id !== recordId));
  };

  const removeExpense = (id: string) => {
    if (confirm('¿Eliminar esta programación?')) {
      setExpenses(expenses.filter(e => e.id !== id));
    }
  };

  const selectedData = useMemo(() => {
    return instances.filter(i => selectedIds.includes(`${i.expense.id}|${i.dueDate.toISOString()}`));
  }, [instances, selectedIds]);

  const generateImage = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const padding = 40;
    const rowHeight = 60;
    const width = 600;
    const height = 180 + (selectedData.length * rowHeight);

    canvas.width = width;
    canvas.height = height;

    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 26px Inter, sans-serif';
    ctx.fillText('LISTA DE PAGOS', padding, 55);

    ctx.font = '14px Inter, sans-serif';
    ctx.fillStyle = '#64748b';
    const dateStr = format(new Date(), "d 'de' MMMM, yyyy - HH:mm", { locale: es });
    ctx.fillText('Generado el: ' + dateStr, padding, 82);

    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padding, 105);
    ctx.lineTo(width - padding, 105);
    ctx.stroke();

    ctx.font = 'bold 13px Inter, sans-serif';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText('CONCEPTO', padding, 135);
    ctx.fillText('BANCO / CUENTA', 240, 135);
    ctx.fillText('MONTO', width - padding - 85, 135);

    let currentY = 175;
    let total = 0;

    selectedData.forEach(item => {
      const amount = item.record?.overrideAmount ?? item.expense.amount;
      total += amount;

      ctx.fillStyle = '#1e293b';
      ctx.font = 'bold 15px Inter, sans-serif';
      ctx.fillText(item.expense.concept.toUpperCase().substring(0, 18), padding, currentY);

      ctx.font = '13px Inter, sans-serif';
      ctx.fillStyle = '#475569';
      ctx.fillText(item.expense.bank + ' • ' + item.expense.accountNumber, 240, currentY);

      ctx.font = 'bold 16px Inter, sans-serif';
      ctx.fillStyle = '#2563eb';
      ctx.fillText(formatCurrency(amount), width - padding - 85, currentY);

      currentY += rowHeight;
    });

    ctx.strokeStyle = '#e2e8f0';
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(padding, currentY - 25);
    ctx.lineTo(width - padding, currentY - 25);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 18px Inter, sans-serif';
    ctx.fillText('TOTAL A DEPOSITAR:', width - padding - 280, currentY + 15);
    ctx.fillStyle = '#2563eb';
    ctx.font = 'bold 22px Inter, sans-serif';
    ctx.fillText(formatCurrency(total), width - padding - 105, currentY + 15);

    return canvas.toDataURL('image/png');
  };

  const handleShareWhatsApp = () => {
    const url = `https://wa.me/?text=${generateWhatsAppMessage(selectedData)}`;
    window.open(url, '_blank');
  };

  const handleDownloadImage = () => {
    const dataUrl = generateImage();
    if (dataUrl) {
      const link = document.createElement('a');
      link.download = `Reporte_Pagos_${format(new Date(), 'yyyyMMdd_HHmm')}.png`;
      link.href = dataUrl;
      link.click();
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col md:flex-row">
      <canvas ref={canvasRef} className="hidden" />
      <input 
        type="file" 
        ref={fileInputRef} 
        onChange={handleImportBackup} 
        accept=".json" 
        className="hidden" 
      />

      {/* Sidebar Navigation */}
      <nav className="w-full md:w-64 bg-slate-900 text-white p-6 flex flex-col gap-8 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-blue-600 rounded-xl flex items-center justify-center shadow-lg shadow-blue-500/30">
            <Wallet className="text-white" size={24} />
          </div>
          <span className="text-xl font-bold tracking-tight">GastoFlow</span>
        </div>

        <div className="flex flex-col gap-2">
          <button onClick={() => setView('dashboard')} className={`flex items-center gap-3 p-3 rounded-xl transition-all ${view === 'dashboard' ? 'bg-blue-600 text-white shadow-md' : 'text-slate-400 hover:bg-slate-800'}`}>
            <LayoutDashboard size={20} />
            <span className="font-medium">Dashboard</span>
          </button>
          <button onClick={() => setView('reports')} className={`flex items-center gap-3 p-3 rounded-xl transition-all ${view === 'reports' ? 'bg-blue-600 text-white shadow-md' : 'text-slate-400 hover:bg-slate-800'}`}>
            <FileText size={20} />
            <span className="font-medium">Reportes</span>
          </button>
          <button onClick={() => setView('settings')} className={`flex items-center gap-3 p-3 rounded-xl transition-all ${view === 'settings' ? 'bg-blue-600 text-white shadow-md' : 'text-slate-400 hover:bg-slate-800'}`}>
            <Settings size={20} />
            <span className="font-medium">Configuración</span>
          </button>
        </div>

        <div className="mt-auto">
          <div className="bg-slate-800 p-4 rounded-2xl">
            <p className="text-xs text-slate-400 mb-1">Presupuesto Mes</p>
            <p className="text-lg font-bold">{formatCurrency(stats.totalDue)}</p>
            <div className="w-full bg-slate-700 h-1.5 rounded-full mt-2 overflow-hidden">
              <div className="bg-blue-500 h-full transition-all duration-500" style={{ width: `${(stats.totalPaid / (stats.totalDue || 1)) * 100}%` }} />
            </div>
          </div>
        </div>
      </nav>

      {/* Main Content Area */}
      <main className="flex-1 overflow-y-auto p-4 md:p-10 pb-32">
        {view === 'dashboard' && (
          <div className="max-w-6xl mx-auto space-y-8">
            <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h1 className="text-3xl font-black text-gray-900">Resumen de Gastos</h1>
                <p className="text-gray-500 font-medium">Gestiona y selecciona tus pagos del día</p>
              </div>

              <div className="flex items-center bg-white p-1 rounded-xl shadow-sm border border-gray-200">
                <button onClick={() => setCurrentMonth(addMonths(currentMonth, -1))} className="p-2 hover:bg-gray-50 rounded-lg text-gray-600"><ChevronLeft size={20} /></button>
                <div className="px-4 flex items-center gap-2 min-w-[140px] justify-center">
                  <CalendarIcon className="text-blue-500" size={18} />
                  <span className="font-bold text-gray-700 capitalize">{format(currentMonth, 'MMMM yyyy', { locale: es })}</span>
                </div>
                <button onClick={() => setCurrentMonth(addMonths(currentMonth, 1))} className="p-2 hover:bg-gray-50 rounded-lg text-gray-600"><ChevronRight size={20} /></button>
              </div>
            </header>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 flex items-center gap-4">
                <div className="w-12 h-12 bg-blue-50 text-blue-600 rounded-2xl flex items-center justify-center"><TrendingUp size={24} /></div>
                <div>
                  <p className="text-sm font-medium text-gray-400 uppercase tracking-wider">Total Mes</p>
                  <p className="text-2xl font-bold text-gray-900">{formatCurrency(stats.totalDue)}</p>
                </div>
              </div>
              <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 flex items-center gap-4">
                <div className="w-12 h-12 bg-green-50 text-green-600 rounded-2xl flex items-center justify-center"><ArrowDownRight size={24} /></div>
                <div>
                  <p className="text-sm font-medium text-gray-400 uppercase tracking-wider">Pagado</p>
                  <p className="text-2xl font-bold text-green-600">{formatCurrency(stats.totalPaid)}</p>
                </div>
              </div>
              <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 flex items-center gap-4">
                <div className="w-12 h-12 bg-amber-50 text-amber-600 rounded-2xl flex items-center justify-center"><ArrowUpRight size={24} /></div>
                <div>
                  <p className="text-sm font-medium text-gray-400 uppercase tracking-wider">Pendiente</p>
                  <p className="text-2xl font-bold text-amber-600">{formatCurrency(stats.totalDue - stats.totalPaid)}</p>
                </div>
              </div>
            </div>

            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-bold text-gray-800 flex items-center gap-2">
                  <CalendarCheck className="text-blue-500" />
                  Pagos del Mes {selectedIds.length > 0 && <span className="text-sm bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full">{selectedIds.length} seleccionados</span>}
                </h2>
                <div className="flex gap-2">
                  {selectedIds.length > 0 && (
                    <button onClick={() => setSelectedIds([])} className="text-gray-400 hover:text-gray-600 px-3 py-2 text-sm font-medium flex items-center gap-1">
                      <X size={16} /> Limpiar
                    </button>
                  )}
                  <button onClick={() => setView('add')} className="bg-blue-600 text-white px-4 py-2 rounded-xl font-bold flex items-center gap-2 shadow-lg shadow-blue-500/20 hover:bg-blue-700 transition-all active:scale-95">
                    <Plus size={20} /> Nuevo
                  </button>
                </div>
              </div>

              {instances.length === 0 ? (
                <div className="bg-white border-2 border-dashed border-gray-200 rounded-2xl p-12 text-center text-gray-400">No hay pagos programados.</div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {instances.map((item, idx) => {
                    const id = `${item.expense.id}|${item.dueDate.toISOString()}`;
                    return (
                      <PaymentCard 
                        key={id}
                        expense={item.expense}
                        dueDate={item.dueDate}
                        record={item.record}
                        isSelected={selectedIds.includes(id)}
                        onToggleSelect={() => toggleSelect(id)}
                        onPay={handlePay}
                        onDeleteRecord={handleDeleteRecord}
                        onUpdateRecord={handleUpdateRecord}
                      />
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}

        {view === 'reports' && (
          <div className="max-w-6xl mx-auto space-y-8">
            <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h1 className="text-3xl font-black text-gray-900">Reporte de Pagos</h1>
                <p className="text-gray-500 font-medium">Historial de pagos efectuados por rango de fecha</p>
              </div>
              <button 
                onClick={exportToExcel}
                className="bg-green-600 text-white px-6 py-3 rounded-2xl font-bold flex items-center gap-2 shadow-lg shadow-green-600/20 hover:bg-green-700 transition-all active:scale-95"
              >
                <FileSpreadsheet size={20} />
                Exportar a Excel
              </button>
            </header>

            <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 space-y-6">
              <div className="flex flex-col md:flex-row items-end gap-4">
                <div className="flex-1 space-y-1">
                  <label className="text-xs font-bold text-gray-400 uppercase tracking-wider flex items-center gap-1">
                    <CalendarIcon size={14} /> Desde
                  </label>
                  <input 
                    type="date" 
                    value={reportStartDate}
                    onChange={(e) => setReportStartDate(e.target.value)}
                    className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none font-medium"
                  />
                </div>
                <div className="flex-1 space-y-1">
                  <label className="text-xs font-bold text-gray-400 uppercase tracking-wider flex items-center gap-1">
                    <CalendarIcon size={14} /> Hasta
                  </label>
                  <input 
                    type="date" 
                    value={reportEndDate}
                    onChange={(e) => setReportEndDate(e.target.value)}
                    className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none font-medium"
                  />
                </div>
                <div className="p-3 bg-blue-50 text-blue-600 rounded-xl flex items-center gap-3 min-w-[200px] border border-blue-100">
                  <div className="w-10 h-10 bg-blue-600 text-white rounded-lg flex items-center justify-center shadow-lg shadow-blue-500/30">
                    <ArrowDownRight size={20} />
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase text-blue-400">Total Pagado</p>
                    <p className="text-lg font-black">{formatCurrency(reportTotal)}</p>
                  </div>
                </div>
              </div>

              <div className="overflow-hidden rounded-2xl border border-gray-100">
                <table className="w-full text-left">
                  <thead className="bg-gray-50 border-b border-gray-100">
                    <tr>
                      <th className="px-6 py-4 text-xs font-bold text-gray-400 uppercase tracking-wider">Fecha Pago</th>
                      <th className="px-6 py-4 text-xs font-bold text-gray-400 uppercase tracking-wider">Concepto</th>
                      <th className="px-6 py-4 text-xs font-bold text-gray-400 uppercase tracking-wider text-right">Monto</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {filteredReports.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="px-6 py-12 text-center text-gray-400 font-medium">
                          No se encontraron pagos efectuados en este rango.
                        </td>
                      </tr>
                    ) : (
                      filteredReports.map(r => (
                        <tr key={r.id} className="hover:bg-gray-50/50 transition-colors">
                          <td className="px-6 py-4">
                            <p className="font-bold text-gray-700">{format(new Date(r.paidDate!), 'dd/MM/yyyy')}</p>
                            <p className="text-[10px] text-gray-400">{format(new Date(r.paidDate!), 'HH:mm')} hrs</p>
                          </td>
                          <td className="px-6 py-4 font-medium text-gray-600 uppercase tracking-tight">
                            {r.concept}
                          </td>
                          <td className="px-6 py-4 text-right">
                            <span className="text-blue-600 font-black">
                              {formatCurrency(r.overrideAmount ?? r.originalAmount)}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {view === 'add' && (
          <div className="max-w-4xl mx-auto py-8">
            <button onClick={() => { setView('dashboard'); setEditingExpense(null); }} className="mb-6 flex items-center gap-2 text-gray-500 hover:text-gray-900 font-semibold">
              <ChevronLeft size={20} /> Volver
            </button>
            <ExpenseForm 
              onSubmit={(exp) => {
                if (editingExpense) {
                  setExpenses(expenses.map(e => e.id === editingExpense.id ? { ...exp, id: e.id, createdAt: e.createdAt } : e));
                } else {
                  setExpenses([...expenses, { ...exp, id: crypto.randomUUID(), createdAt: new Date().toISOString() }]);
                }
                setEditingExpense(null);
                setView('dashboard');
              }} 
              onCancel={() => { setView('dashboard'); setEditingExpense(null); }} 
              initialData={editingExpense || undefined}
            />
          </div>
        )}

        {view === 'settings' && (
          <div className="max-w-4xl mx-auto space-y-10">
            <header className="flex items-center justify-between">
              <div>
                <h1 className="text-3xl font-black text-gray-900">Configuración</h1>
                <p className="text-gray-500 font-medium">Gestiona tus programaciones y respaldos</p>
              </div>
            </header>

            {/* Data Maintenance Section */}
            <section className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden">
              <div className="p-6 border-b border-gray-50 bg-slate-50/50 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-slate-800 text-white rounded-xl shadow-lg">
                    <Database size={20} />
                  </div>
                  <div>
                    <h2 className="font-bold text-gray-900">Mantenimiento de Datos</h2>
                    <p className="text-xs text-gray-500">Crea o restaura copias de seguridad locales</p>
                  </div>
                </div>
              </div>
              <div className="p-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="p-4 bg-blue-50 rounded-2xl border border-blue-100 flex flex-col justify-between gap-4">
                    <div>
                      <h3 className="font-bold text-blue-900 mb-1">Exportar Base de Datos</h3>
                      <p className="text-xs text-blue-700/70">Descarga todas tus programaciones y registros en un archivo JSON seguro.</p>
                    </div>
                    <button 
                      onClick={handleExportBackup}
                      className="w-full py-3 bg-blue-600 text-white rounded-xl font-bold flex items-center justify-center gap-2 hover:bg-blue-700 transition-all shadow-md active:scale-95"
                    >
                      <DownloadCloud size={18} /> Respaldar ahora (JSON)
                    </button>
                  </div>

                  <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 flex flex-col justify-between gap-4">
                    <div>
                      <h3 className="font-bold text-slate-900 mb-1">Recuperar Datos</h3>
                      <p className="text-xs text-slate-700/70">Carga un archivo de respaldo previo para restaurar toda tu información.</p>
                    </div>
                    <button 
                      onClick={() => fileInputRef.current?.click()}
                      className="w-full py-3 bg-slate-800 text-white rounded-xl font-bold flex items-center justify-center gap-2 hover:bg-slate-900 transition-all shadow-md active:scale-95"
                    >
                      <UploadCloud size={18} /> Restaurar respaldo
                    </button>
                  </div>

                  {/* New Bank Accounts Export Block */}
                  <div className="p-4 bg-indigo-50 rounded-2xl border border-indigo-100 flex flex-col justify-between gap-4 md:col-span-2">
                    <div>
                      <h3 className="font-bold text-indigo-900 mb-1">Listado de Cuentas Bancarias</h3>
                      <p className="text-xs text-indigo-700/70">Genera un archivo de texto (.txt) solo con los datos de tus bancos y cuentas para compartir o imprimir fácilmente.</p>
                    </div>
                    <button 
                      onClick={handleExportBankAccounts}
                      className="w-full py-3 bg-indigo-600 text-white rounded-xl font-bold flex items-center justify-center gap-2 hover:bg-indigo-700 transition-all shadow-md active:scale-95"
                    >
                      <CreditCard size={18} /> Exportar Cuentas (.txt)
                    </button>
                  </div>
                </div>
              </div>
            </section>

            {/* Expenses Management Section */}
            <section className="space-y-4">
              <h2 className="text-xl font-black text-gray-900 flex items-center gap-2">
                <Settings className="text-blue-500" size={24} /> Programaciones Activas
              </h2>
              <div className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden">
                <table className="w-full text-left">
                  <thead className="bg-gray-50 border-b border-gray-100">
                    <tr>
                      <th className="px-6 py-4 text-xs font-bold text-gray-400 uppercase tracking-wider">Concepto</th>
                      <th className="px-6 py-4 text-xs font-bold text-gray-400 uppercase tracking-wider">Recurrencia</th>
                      <th className="px-6 py-4 text-xs font-bold text-gray-400 uppercase tracking-wider text-right">Monto</th>
                      <th className="px-6 py-4 text-xs font-bold text-gray-400 uppercase tracking-wider text-center">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {expenses.map(expense => (
                      <tr key={expense.id} className="hover:bg-gray-50 transition-colors">
                        <td className="px-6 py-4">
                          <div className="font-bold text-gray-900">{expense.concept}</div>
                          <div className="text-xs text-gray-400">{expense.bank} • {expense.accountNumber}</div>
                        </td>
                        <td className="px-6 py-4">
                          <div className="text-sm font-medium text-gray-700 capitalize">{expense.recurrenceType === RecurrenceType.MONTHLY ? 'Mensual' : 'Semanal'}</div>
                          <div className="text-xs text-gray-400">Día {expense.recurrenceValue}</div>
                        </td>
                        <td className="px-6 py-4 text-right">
                          <span className="text-blue-600 font-bold">{formatCurrency(expense.amount)}</span>
                        </td>
                        <td className="px-6 py-4 text-center">
                          <div className="flex justify-center gap-2">
                            <button onClick={() => { setEditingExpense(expense); setView('add'); }} className="p-2 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg">
                              <Edit2 size={18} />
                            </button>
                            <button onClick={() => removeExpense(expense.id)} className="p-2 text-red-400 hover:text-red-600 hover:bg-red-50 rounded-lg">
                              <Trash2 size={18} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {expenses.length === 0 && (
                      <tr>
                        <td colSpan={4} className="px-6 py-12 text-center text-gray-400 italic">No hay programaciones registradas.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}

        {view === 'add' && (
          <div className="max-w-4xl mx-auto py-8">
            <button onClick={() => { setView('dashboard'); setEditingExpense(null); }} className="mb-6 flex items-center gap-2 text-gray-500 hover:text-gray-900 font-semibold">
              <ChevronLeft size={20} /> Volver
            </button>
            <ExpenseForm 
              onSubmit={(exp) => {
                if (editingExpense) {
                  setExpenses(expenses.map(e => e.id === editingExpense.id ? { ...exp, id: e.id, createdAt: e.createdAt } : e));
                } else {
                  setExpenses([...expenses, { ...exp, id: crypto.randomUUID(), createdAt: new Date().toISOString() }]);
                }
                setEditingExpense(null);
                setView('dashboard');
              }} 
              onCancel={() => { setView('dashboard'); setEditingExpense(null); }} 
              initialData={editingExpense || undefined}
            />
          </div>
        )}
      </main>

      {/* Floating Action Bar for Selection */}
      {selectedIds.length > 0 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 w-[95%] max-w-2xl bg-slate-900 text-white p-4 rounded-3xl shadow-2xl z-50 animate-in fade-in slide-in-from-bottom-10 flex flex-col sm:flex-row items-center justify-between gap-4 border border-slate-700">
          <div className="flex items-center gap-4">
            <div className="bg-blue-600 p-2 rounded-xl">
              <CheckSquare size={24} />
            </div>
            <div>
              <p className="text-xs text-slate-400 font-bold uppercase tracking-wider">Resumen del Día</p>
              <p className="text-lg font-bold">
                {selectedIds.length} pagos - <span className="text-blue-400">{formatCurrency(selectedData.reduce((acc, curr) => acc + (curr.record?.overrideAmount ?? curr.expense.amount), 0))}</span>
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button 
              onClick={handleDownloadImage}
              className="flex-1 sm:flex-none px-4 py-2 bg-slate-800 hover:bg-slate-700 rounded-xl font-bold flex items-center justify-center gap-2 transition-colors border border-slate-700"
            >
              <Download size={18} /> <span className="sm:hidden lg:inline">Imagen</span>
            </button>
            <button 
              onClick={handleShareWhatsApp}
              className="flex-1 sm:flex-none px-6 py-2 bg-green-600 hover:bg-green-700 rounded-xl font-bold flex items-center justify-center gap-2 transition-all shadow-lg shadow-green-900/20 active:scale-95"
            >
              <MessageCircle size={18} /> <span className="sm:hidden lg:inline">WhatsApp</span>
            </button>
            <button onClick={() => setSelectedIds([])} className="p-2 text-slate-400 hover:text-white">
              <X size={20} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;
