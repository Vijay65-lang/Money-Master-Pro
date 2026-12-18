import React, { useState, useEffect, useMemo, Component, ErrorInfo, ReactNode } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  LayoutDashboard,
  PieChart,
  TrendingUp,
  Grid,
  Plus,
  ArrowUpCircle,
  ArrowDownCircle,
  Trash2,
  Bot,
  X,
  Settings,
  LogOut,
  ChevronRight,
  ChevronLeft,
  Moon,
  Sun,
  Wallet,
  AlertCircle,
  CheckCircle2,
  BarChart3,
  Loader2,
  RefreshCw,
  FileText,
  UserCog,
  Save,
  Search,
  Trophy,
  Sparkles,
  ShieldCheck,
  Bell,
  FileSpreadsheet,
  HardDrive,
  Database,
  Cloud,
  Menu,
} from 'lucide-react';
import {
  ResponsiveContainer,
  Tooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Cell,
} from 'recharts';
import {
  Transaction,
  TransactionType,
  ViewState,
  Category,
  UserProfile,
  CurrencyCode,
  CURRENCY_SYMBOLS,
  Theme,
} from './types';
import { Investments } from './components/Investments';
import { Tools } from './components/Tools';
import { getFinancialAdvice } from './services/geminiService';
import {
  auth,
  fbLoginWithGoogle,
  fbLogout,
  fbGetOrCreateProfile,
  fbSaveTransaction,
  fbDeleteTransaction,
  fbSubscribeTransactions,
  fbLoadTransactions,
  fbUpdateProfile,
  fbPurgeUserTransactions,
} from './services/firebaseService';

// --- ERROR BOUNDARY ---

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class ErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error.message || 'An unexpected error occurred.' };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('App ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-4 sm:p-6">
          <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 text-center space-y-4 animate-scale-up">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-900/20 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto">
              <AlertCircle size={24} />
            </div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">Something went wrong</h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 break-words">
              {this.state.message.startsWith('{')
                ? 'A database permission or connection error occurred. Please try signing in again.'
                : this.state.message}
            </p>
            <button
              onClick={() => window.location.reload()}
              className="w-full py-3 px-4 bg-brand-600 hover:bg-brand-700 text-white font-semibold rounded-xl text-sm interactive-press"
            >
              Reload Application
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

// --- FORMATTING & ANIMATION HELPERS ---

const AnimatedNumber = ({
  value,
  currency,
  privacyMode,
  precision = 0,
}: {
  value: number;
  currency: CurrencyCode;
  privacyMode: boolean;
  precision?: number;
}) => {
  const [displayValue, setDisplayValue] = useState(value);

  useEffect(() => {
    const start = displayValue;
    const end = value;
    if (start === end) return;
    const duration = 350;
    let startTimestamp: number | null = null;
    let rafId = 0;

    const step = (timestamp: number) => {
      if (!startTimestamp) startTimestamp = timestamp;
      const progress = Math.min((timestamp - startTimestamp) / duration, 1);
      const easeOut = 1 - Math.pow(1 - progress, 3);
      setDisplayValue(start + (end - start) * easeOut);
      if (progress < 1) {
        rafId = window.requestAnimationFrame(step);
      }
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [value]);

  if (privacyMode) return <span className="tabular-nums font-mono">••••</span>;
  const symbol = CURRENCY_SYMBOLS[currency] || currency;
  return (
    <span className="tabular-nums">
      {symbol}
      {displayValue.toLocaleString(undefined, {
        minimumFractionDigits: precision,
        maximumFractionDigits: precision,
      })}
    </span>
  );
};

const SafeFormattedText = ({ text }: { text: string }) => {
  const lines = text.split('\n');
  return (
    <div className="space-y-2 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
      {lines.map((line, lineIdx) => {
        if (!line.trim()) return <div key={lineIdx} className="h-1" />;
        const parts = line.split(/(\*\*.*?\*\*)/g);
        return (
          <p key={lineIdx}>
            {parts.map((part, partIdx) => {
              if (part.startsWith('**') && part.endsWith('**')) {
                return (
                  <strong key={partIdx} className="font-bold text-slate-900 dark:text-white">
                    {part.slice(2, -2)}
                  </strong>
                );
              }
              return <React.Fragment key={partIdx}>{part}</React.Fragment>;
            })}
          </p>
        );
      })}
    </div>
  );
};

const Toast = ({
  message,
  type,
  onClose,
}: {
  message: string;
  type: 'success' | 'error' | 'info';
  onClose: () => void;
}) => {
  useEffect(() => {
    const timer = setTimeout(onClose, 3200);
    return () => clearTimeout(timer);
  }, [onClose]);

  const bg =
    type === 'success'
      ? 'bg-emerald-600'
      : type === 'error'
      ? 'bg-rose-600'
      : 'bg-slate-900 dark:bg-brand-600';

  return (
    <div
      className={`fixed top-4 right-4 left-4 sm:left-auto z-[100] ${bg} text-white px-4 sm:px-5 py-3.5 rounded-2xl shadow-xl animate-slide-down flex items-center gap-3 text-sm font-semibold`}
    >
      {type === 'success' ? (
        <CheckCircle2 size={18} className="shrink-0" />
      ) : type === 'error' ? (
        <AlertCircle size={18} className="shrink-0" />
      ) : (
        <Sparkles size={18} className="shrink-0" />
      )}
      <span className="truncate">{message}</span>
    </div>
  );
};

// --- CONSTANTS ---
const CHART_COLORS = ['#4f46e5', '#10b981', '#f59e0b', '#ec4899', '#06b6d4', '#8b5cf6'];

const INCOME_CATEGORIES = [
  Category.SALARY,
  Category.FREELANCE,
  Category.BUSINESS,
  Category.INVESTMENTS,
  Category.RENTAL,
  Category.DIVIDENDS,
  Category.INTEREST,
  Category.BONUS,
  Category.REFUNDS,
  Category.GIFTS,
  Category.GRANTS,
  Category.OTHERS,
];

const EXPENSE_CATEGORIES = [
  Category.FOOD,
  Category.GROCERIES,
  Category.HOUSING,
  Category.BILLS,
  Category.TRAVEL,
  Category.SHOPPING,
  Category.MEDICAL,
  Category.ENTERTAINMENT,
  Category.EDUCATION,
  Category.DEBT,
  Category.INSURANCE,
  Category.PERSONAL,
  Category.TAXES,
  Category.CHARITY,
  Category.OTHERS,
];

// --- UI SUB-COMPONENTS ---

const SurfaceCard = ({
  children,
  className = '',
  delay = 0,
}: {
  children?: React.ReactNode;
  className?: string;
  delay?: number;
}) => (
  <div
    style={delay ? { animationDelay: `${delay}ms` } : undefined}
    className={`bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl sm:rounded-3xl ${
      delay ? 'animate-stagger' : ''
    } ${className}`}
  >
    {children}
  </div>
);

const StatCard = ({
  title,
  amount,
  type,
  currency,
  privacyMode,
  subtitle,
  delay = 0,
  className = '',
}: {
  title: string;
  amount: number;
  type: 'neutral' | 'success' | 'danger';
  currency: CurrencyCode;
  privacyMode: boolean;
  subtitle?: string;
  delay?: number;
  className?: string;
}) => {
  const accentText =
    type === 'success'
      ? 'text-emerald-600 dark:text-emerald-400'
      : type === 'danger'
      ? 'text-rose-600 dark:text-rose-400'
      : 'text-slate-900 dark:text-white';

  const iconBg =
    type === 'success'
      ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-900/20 dark:text-emerald-400'
      : type === 'danger'
      ? 'bg-rose-50 text-rose-600 dark:bg-rose-900/20 dark:text-rose-400'
      : 'bg-brand-50 text-brand-600 dark:bg-brand-900/20 dark:text-brand-400';

  return (
    <SurfaceCard delay={delay} className={`p-5 sm:p-6 interactive-card ${className}`}>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">{title}</p>
          <h3
            className={`text-2xl sm:text-3xl font-extrabold tracking-tight mt-1.5 tabular-nums truncate ${accentText}`}
          >
            <AnimatedNumber value={amount} currency={currency} privacyMode={privacyMode} precision={0} />
          </h3>
          {subtitle && (
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 tabular-nums truncate">
              {subtitle}
            </p>
          )}
        </div>
        <div className={`p-2.5 sm:p-3 rounded-2xl shrink-0 ${iconBg}`}>
          {type === 'success' ? (
            <ArrowUpCircle size={20} />
          ) : type === 'danger' ? (
            <ArrowDownCircle size={20} />
          ) : (
            <Wallet size={20} />
          )}
        </div>
      </div>
    </SurfaceCard>
  );
};

const NavButton = ({
  active,
  onClick,
  icon: Icon,
  label,
  desktop,
  compactTablet,
}: {
  active: boolean;
  onClick: () => void;
  icon: any;
  label?: string;
  desktop?: boolean;
  compactTablet?: boolean;
}) => (
  <button
    onClick={onClick}
    title={label}
    aria-label={label}
    className={`flex items-center gap-3 w-full rounded-xl transition-all duration-150 whitespace-nowrap shrink-0 interactive-press ${
      desktop
        ? `${compactTablet ? 'md:justify-center lg:justify-start md:px-0 lg:px-4' : 'px-4'} py-3 min-h-[44px] ${
            active
              ? 'bg-brand-600 text-white font-semibold'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white font-medium'
          }`
        : `justify-center min-w-[44px] min-h-[44px] px-2 py-1.5 ${
            active ? 'text-brand-600 dark:text-brand-400' : 'text-slate-400 dark:text-slate-500'
          }`
    }`}
  >
    <Icon size={desktop ? 19 : 21} strokeWidth={active ? 2.4 : 2} className="shrink-0" />
    {desktop && (
      <span className={`text-sm ${compactTablet ? 'md:hidden lg:inline' : ''}`}>{label}</span>
    )}
  </button>
);

const MonthSelector = ({
  selectedDate,
  onDateChange,
}: {
  selectedDate: Date;
  onDateChange: (d: Date) => void;
}) => {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const currentYear = selectedDate.getFullYear();

  return (
    <div className="flex items-center gap-2 overflow-x-auto no-scrollbar max-w-full pb-0.5">
      <div className="flex items-center bg-slate-100 dark:bg-slate-800 rounded-xl p-1 shrink-0">
        <button
          onClick={() => onDateChange(new Date(currentYear - 1, selectedDate.getMonth(), 1))}
          className="p-2 sm:p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 transition-colors interactive-press"
          aria-label="Previous year"
        >
          <ChevronLeft size={14} />
        </button>
        <span className="px-2 text-xs font-mono font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
          {currentYear}
        </span>
        <button
          onClick={() => onDateChange(new Date(currentYear + 1, selectedDate.getMonth(), 1))}
          className="p-2 sm:p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 transition-colors interactive-press"
          aria-label="Next year"
        >
          <ChevronRight size={14} />
        </button>
      </div>

      <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl overflow-x-auto no-scrollbar">
        {months.map((m, idx) => {
          const isActive = selectedDate.getMonth() === idx;
          return (
            <button
              key={m}
              onClick={() => onDateChange(new Date(currentYear, idx, 1))}
              className={`px-2.5 py-2 sm:py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap shrink-0 interactive-press ${
                isActive
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {m}
            </button>
          );
        })}
      </div>
    </div>
  );
};

const GoalCard = ({
  income,
  expense,
  currency,
  privacyMode,
}: {
  income: number;
  expense: number;
  currency: CurrencyCode;
  privacyMode: boolean;
}) => {
  const savings = income - expense;
  const goal = income * 0.2;
  const progress = income > 0 ? Math.min(100, Math.max(0, (savings / goal) * 100)) : 0;

  return (
    <div
      style={{ animationDelay: '160ms' }}
      className="p-5 sm:p-6 rounded-2xl sm:rounded-3xl bg-gradient-to-br from-brand-600 to-indigo-700 text-white animate-stagger interactive-card"
    >
      <div className="flex justify-between items-start mb-4 sm:mb-5">
        <div>
          <h4 className="text-base sm:text-lg font-bold tracking-tight flex items-center gap-2">
            <Trophy size={18} className="text-indigo-200 shrink-0" /> Monthly Savings Goal
          </h4>
          <p className="text-xs text-indigo-100 mt-0.5">Target: 20% of monthly income</p>
        </div>
        <span className="text-xs font-mono font-semibold bg-white/15 px-2.5 py-1 rounded-lg tabular-nums shrink-0">
          {progress.toFixed(0)}%
        </span>
      </div>

      <div className="mb-3">
        <p className="text-2xl sm:text-3xl font-extrabold tabular-nums">
          <AnimatedNumber value={savings} currency={currency} privacyMode={privacyMode} />
        </p>
        <div className="h-2.5 w-full bg-black/20 rounded-full overflow-hidden mt-3">
          <div
            className="h-full bg-white rounded-full transition-all duration-500 ease-out"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>

      <p className="text-xs text-indigo-100">
        {income === 0
          ? 'Log your income for this month to track your 20% savings benchmark.'
          : progress >= 100
          ? 'You have exceeded your 20% savings goal for this month.'
          : progress >= 50
          ? 'Over halfway to your monthly savings target.'
          : 'Keep expenses controlled to reach your 20% target.'}
      </p>
    </div>
  );
};

// --- MAIN APPLICATION ---

const MoneyMasterApp = () => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [view, setView] = useState<ViewState>(ViewState.HOME);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showAiChat, setShowAiChat] = useState(false);
  const [showAddTxModal, setShowAddTxModal] = useState(false);
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' | 'info' } | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [activityFilter, setActivityFilter] = useState<'ALL' | 'EXPENSE' | 'INCOME'>('ALL');
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [syncing, setSyncing] = useState(false);

  // AI Chat State
  const [chatQuery, setChatQuery] = useState('');
  const [chatResponse, setChatResponse] = useState('');
  const [chatLoading, setChatLoading] = useState(false);

  // Profile Edit State
  const [editName, setEditName] = useState('');

  const showToast = (msg: string, type: 'success' | 'error' | 'info' = 'info') => {
    setToast({ msg, type });
  };

  // Auth listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      try {
        if (firebaseUser) {
          const profile = await fbGetOrCreateProfile(firebaseUser);
          setUser(profile);
          setEditName(profile.name);
        } else {
          setUser(null);
          setTransactions([]);
        }
      } catch (e) {
        console.error('Auth Initialization Error:', e);
        showToast('Could not load your Firebase profile.', 'error');
      } finally {
        setAuthReady(true);
        setLoading(false);
      }
    });
    return () => unsubscribe();
  }, []);

  // Real-time Firestore transactions subscription gated on authReady & user
  useEffect(() => {
    if (!authReady || !user?.id) return;
    const unsubscribe = fbSubscribeTransactions(
      user.id,
      (txs) => setTransactions(txs),
      (err) => {
        console.error('Transaction subscription error:', err);
        showToast('Real-time sync interrupted.', 'error');
      }
    );
    return () => unsubscribe();
  }, [authReady, user?.id]);

  // Theme class sync
  useEffect(() => {
    if (user?.theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [user?.theme]);

  const handleSelectView = (nextView: ViewState) => {
    setView(nextView);
    setMobileMenuOpen(false);
  };

  const handleLogin = (loggedInUser: UserProfile) => {
    setUser(loggedInUser);
    setEditName(loggedInUser.name);
    showToast(`Welcome back, ${loggedInUser.name}`, 'success');
  };

  const handleLogout = async () => {
    setMobileMenuOpen(false);
    await fbLogout();
    setUser(null);
    setTransactions([]);
    setView(ViewState.HOME);
    showToast('Signed out', 'info');
  };

  // Monthly filtered transactions
  const monthlyTransactions = useMemo(() => {
    return transactions.filter((t) => {
      const tDate = new Date(t.date);
      return (
        tDate.getMonth() === selectedDate.getMonth() &&
        tDate.getFullYear() === selectedDate.getFullYear()
      );
    });
  }, [transactions, selectedDate]);

  const filteredTransactions = useMemo(() => {
    return monthlyTransactions.filter((t) => {
      const matchesSearch =
        t.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        String(t.category).toLowerCase().includes(searchQuery.toLowerCase());
      const matchesType =
        activityFilter === 'ALL' ||
        (activityFilter === 'EXPENSE' && t.type === TransactionType.EXPENSE) ||
        (activityFilter === 'INCOME' && t.type === TransactionType.INCOME);
      return matchesSearch && matchesType;
    });
  }, [monthlyTransactions, searchQuery, activityFilter]);

  const income = useMemo(
    () =>
      monthlyTransactions
        .filter((t) => t.type === TransactionType.INCOME)
        .reduce((sum, t) => sum + t.amount, 0),
    [monthlyTransactions]
  );

  const expense = useMemo(
    () =>
      monthlyTransactions
        .filter((t) => t.type === TransactionType.EXPENSE)
        .reduce((sum, t) => sum + t.amount, 0),
    [monthlyTransactions]
  );

  const balance = income - expense;
  const savingsRate = income > 0 ? Math.round(((income - expense) / income) * 100) : 0;
  const budgetUsagePct = income > 0 ? Math.round((expense / income) * 100) : 0;

  // Expense category breakdown for Overview chart
  const categoryBreakdown = useMemo(() => {
    const totals: Record<string, number> = {};
    monthlyTransactions
      .filter((t) => t.type === TransactionType.EXPENSE)
      .forEach((t) => {
        const cat = String(t.category || 'Others');
        totals[cat] = (totals[cat] || 0) + t.amount;
      });
    return Object.entries(totals)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 6);
  }, [monthlyTransactions]);

  const handleAddTx = async (
    title: string,
    amount: number,
    type: TransactionType,
    selectedCategory: string,
    dateStr: string,
    notes: string
  ) => {
    if (!user) return;
    const newTx: Transaction = {
      id: crypto.randomUUID(),
      title: title.trim(),
      amount,
      type,
      category: selectedCategory as Category,
      date: new Date(dateStr).toISOString(),
      ...(notes.trim() ? { notes: notes.trim() } : {}),
    };

    try {
      await fbSaveTransaction(user.id, newTx);
      showToast('Transaction saved to cloud', 'success');
      setShowAddTxModal(false);
    } catch (err) {
      console.error('Save transaction failed:', err);
      showToast('Failed to save transaction.', 'error');
    }
  };

  const handleDeleteTx = async (id: string) => {
    try {
      await fbDeleteTransaction(id);
      showToast('Transaction deleted', 'info');
    } catch (err) {
      console.error('Delete transaction failed:', err);
      showToast('Failed to delete transaction.', 'error');
    }
  };

  const handleAskAi = async () => {
    if (!chatQuery.trim() || !user) return;
    setChatLoading(true);
    const symbol = CURRENCY_SYMBOLS[user.currency] || user.currency;
    const context = `User: ${user.name}, Currency: ${user.currency} (${symbol}), Month: ${selectedDate.toLocaleString('default', { month: 'long', year: 'numeric' })}, Income: ${income}, Expense: ${expense}, Net Balance: ${balance}. Top Categories: ${JSON.stringify(categoryBreakdown)}. Recent Transactions: ${JSON.stringify(monthlyTransactions.slice(0, 8))}`;
    const response = await getFinancialAdvice(chatQuery, context);
    setChatResponse(response);
    setChatLoading(false);
  };

  const handleExportCSV = () => {
    const headers = ['ID', 'Date', 'Type', 'Category', 'Title', 'Amount', 'Notes'];
    const rows = transactions.map((t) => [
      t.id,
      new Date(t.date).toISOString().split('T')[0],
      t.type,
      `"${String(t.category).replace(/"/g, '""')}"`,
      `"${t.title.replace(/"/g, '""')}"`,
      t.amount,
      `"${(t.notes || '').replace(/"/g, '""')}"`,
    ]);
    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `money-master-transactions-${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    showToast('CSV exported', 'success');
  };

  const handleExportBackup = () => {
    if (!user) return;
    const payload = {
      exportedAt: new Date().toISOString(),
      profile: user,
      transactions,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `money-master-backup-${new Date().toISOString().split('T')[0]}.json`;
    link.click();
    URL.revokeObjectURL(url);
    showToast('Backup downloaded', 'success');
  };

  const handleRefreshSync = async () => {
    if (!user) return;
    setSyncing(true);
    try {
      const fresh = await fbLoadTransactions(user.id);
      setTransactions(fresh);
      showToast(`Synced ${fresh.length} transactions from Firebase`, 'success');
    } catch {
      showToast('Sync failed. Check connection.', 'error');
    } finally {
      setSyncing(false);
    }
  };

  const handlePurgeAll = async () => {
    if (!user) return;
    if (!confirm('Are you sure? This permanently deletes all of your cloud transactions.')) return;
    try {
      const deletedCount = await fbPurgeUserTransactions(user.id);
      setTransactions([]);
      showToast(`Deleted ${deletedCount} transactions from Firebase`, 'info');
    } catch {
      showToast('Failed to purge transactions.', 'error');
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center gap-4 p-4">
        <div className="w-12 h-12 rounded-2xl bg-brand-600 text-white flex items-center justify-center animate-scale-up">
          <Loader2 size={24} className="animate-spin" />
        </div>
        <div className="text-center animate-fade-in">
          <p className="text-base font-bold text-slate-900 dark:text-white">Money Master Pro</p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Connecting to Firebase…</p>
        </div>
      </div>
    );
  }

  if (!user) return <AuthScreen onLogin={handleLogin} />;

  const navItems = [
    { view: ViewState.HOME, icon: LayoutDashboard, label: 'Overview' },
    { view: ViewState.EXPENSES, icon: PieChart, label: 'Expenses' },
    { view: ViewState.INCOME, icon: TrendingUp, label: 'Income' },
    { view: ViewState.INVESTMENTS, icon: BarChart3, label: 'Wealth Planner' },
    { view: ViewState.TOOLS, icon: Grid, label: 'Calculators' },
  ];

  return (
    <div className="flex h-[100dvh] bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 overflow-hidden font-sans">
      {toast && <Toast message={toast.msg} type={toast.type} onClose={() => setToast(null)} />}

      {/* DESKTOP & TABLET ADAPTIVE SIDEBAR (icon-rail on md, full sidebar on lg+) */}
      <aside className="hidden md:flex md:w-20 lg:w-64 xl:w-72 shrink-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex-col h-full md:px-3 lg:px-6 py-6 transition-[width] duration-200">
        <div className="flex items-center md:justify-center lg:justify-start gap-3 px-1 lg:px-2 mb-8">
          <div className="bg-brand-600 p-2.5 rounded-xl text-white shrink-0">
            <Wallet size={22} />
          </div>
          <span className="md:hidden lg:inline text-lg font-extrabold text-slate-900 dark:text-white tracking-tight whitespace-nowrap">
            Money Master
          </span>
        </div>

        <nav className="space-y-1.5 flex-1 overflow-y-auto no-scrollbar">
          {navItems.map((item) => (
            <NavButton
              key={item.view}
              desktop
              compactTablet
              active={view === item.view}
              onClick={() => handleSelectView(item.view)}
              icon={item.icon}
              label={item.label}
            />
          ))}
          <div className="my-4 border-t border-slate-100 dark:border-slate-800" />
          <NavButton
            desktop
            compactTablet
            active={view === ViewState.PROFILE}
            onClick={() => handleSelectView(ViewState.PROFILE)}
            icon={Settings}
            label="Settings"
          />
        </nav>

        <div className="mt-auto pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
          <div className="flex items-center md:justify-center lg:justify-start gap-3 px-1 lg:px-2">
            <div
              title={`${user.name} (${user.email})`}
              className="w-10 h-10 rounded-xl bg-brand-600 flex items-center justify-center text-white font-bold text-sm shrink-0"
            >
              {user.name.charAt(0).toUpperCase()}
            </div>
            <div className="md:hidden lg:block flex-1 min-w-0">
              <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{user.name}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{user.email}</p>
            </div>
          </div>
          <button
            onClick={handleLogout}
            title="Sign Out"
            aria-label="Sign Out"
            className="flex items-center justify-center gap-2 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-900/20 w-full py-2.5 min-h-[42px] rounded-xl transition-colors border border-rose-200 dark:border-rose-900/40 interactive-press"
          >
            <LogOut size={15} className="shrink-0" />
            <span className="md:hidden lg:inline">Sign Out</span>
          </button>
        </div>
      </aside>

      {/* MOBILE SLIDE-OVER DRAWER (Full access to all views on mobile) */}
      {mobileMenuOpen && (
        <div
          className="md:hidden fixed inset-0 z-[80] bg-slate-950/60 backdrop-blur-sm flex animate-fade-in"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileMenuOpen(false);
          }}
        >
          <div className="w-72 max-w-[82vw] bg-white dark:bg-slate-900 h-full p-5 flex flex-col border-r border-slate-200 dark:border-slate-800 animate-drawer-in">
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-2.5">
                <div className="bg-brand-600 p-2 rounded-xl text-white">
                  <Wallet size={20} />
                </div>
                <span className="text-base font-extrabold text-slate-900 dark:text-white">
                  Money Master
                </span>
              </div>
              <button
                onClick={() => setMobileMenuOpen(false)}
                className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 min-w-[44px] min-h-[44px] flex items-center justify-center"
                aria-label="Close navigation menu"
              >
                <X size={20} />
              </button>
            </div>

            <nav className="space-y-1.5 flex-1 overflow-y-auto no-scrollbar">
              {navItems.map((item) => (
                <NavButton
                  key={item.view}
                  desktop
                  active={view === item.view}
                  onClick={() => handleSelectView(item.view)}
                  icon={item.icon}
                  label={item.label}
                />
              ))}
              <div className="my-3 border-t border-slate-100 dark:border-slate-800" />
              <NavButton
                desktop
                active={view === ViewState.PROFILE}
                onClick={() => handleSelectView(ViewState.PROFILE)}
                icon={Settings}
                label="Settings"
              />
            </nav>

            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
              <div className="flex items-center gap-3 px-1">
                <div className="w-10 h-10 rounded-xl bg-brand-600 flex items-center justify-center text-white font-bold text-sm shrink-0">
                  {user.name.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{user.name}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{user.email}</p>
                </div>
              </div>
              <button
                onClick={handleLogout}
                className="flex items-center justify-center gap-2 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-900/20 w-full py-3 rounded-xl transition-colors border border-rose-200 dark:border-rose-900/40"
              >
                <LogOut size={15} /> Sign Out
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MOBILE BOTTOM QUICK-NAV (Safe-area aware, <= 12% height) */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 px-3 pt-1.5 pb-safe flex justify-around items-center">
        <NavButton
          active={view === ViewState.HOME}
          onClick={() => handleSelectView(ViewState.HOME)}
          icon={LayoutDashboard}
          label="Overview"
        />
        <NavButton
          active={view === ViewState.EXPENSES}
          onClick={() => handleSelectView(ViewState.EXPENSES)}
          icon={PieChart}
          label="Expenses"
        />
        <button
          onClick={() => setShowAddTxModal(true)}
          className="w-12 h-12 bg-brand-600 hover:bg-brand-700 rounded-2xl flex items-center justify-center text-white shadow-md interactive-press shrink-0"
          aria-label="Log Transaction"
        >
          <Plus size={22} />
        </button>
        <NavButton
          active={view === ViewState.INCOME}
          onClick={() => handleSelectView(ViewState.INCOME)}
          icon={TrendingUp}
          label="Income"
        />
        <NavButton
          active={view === ViewState.TOOLS}
          onClick={() => handleSelectView(ViewState.TOOLS)}
          icon={Grid}
          label="Calculators"
        />
      </nav>

      {/* MAIN WORKSPACE */}
      <div className="flex-1 flex flex-col h-full min-w-0 overflow-hidden">
        <header className="px-4 sm:px-6 md:px-8 py-3.5 sm:py-4 flex flex-col xl:flex-row xl:items-center justify-between gap-3 sm:gap-4 shrink-0 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 z-30 md:sticky md:top-0">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                onClick={() => setMobileMenuOpen(true)}
                className="md:hidden p-2 -ml-1 rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 min-w-[44px] min-h-[44px] flex items-center justify-center interactive-press shrink-0"
                aria-label="Open navigation menu"
              >
                <Menu size={20} />
              </button>
              <div className="min-w-0">
                <h2 className="text-lg sm:text-xl md:text-2xl font-bold text-slate-900 dark:text-white tracking-tight truncate">
                  {view === ViewState.HOME && 'Financial Overview'}
                  {view === ViewState.EXPENSES && 'Expenses'}
                  {view === ViewState.INCOME && 'Income'}
                  {view === ViewState.INVESTMENTS && 'Wealth Planner'}
                  {view === ViewState.TOOLS && 'Financial Calculators'}
                  {view === ViewState.PROFILE && 'Account & Settings'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {selectedDate.toLocaleString('default', { month: 'long', year: 'numeric' })} · Firebase Synced
                </p>
              </div>
            </div>

            <button
              onClick={() => setShowAddTxModal(true)}
              className="hidden sm:flex xl:hidden items-center gap-2 bg-brand-600 hover:bg-brand-700 text-white px-3.5 py-2.5 rounded-xl font-semibold text-xs transition-colors whitespace-nowrap shrink-0 interactive-press"
            >
              <Plus size={16} /> Log Entry
            </button>
          </div>

          <div className="flex items-center gap-3 overflow-x-auto no-scrollbar">
            <MonthSelector selectedDate={selectedDate} onDateChange={setSelectedDate} />
            <button
              onClick={() => setShowAddTxModal(true)}
              className="hidden xl:flex items-center gap-2 bg-brand-600 hover:bg-brand-700 text-white px-4 py-2.5 rounded-xl font-semibold text-xs transition-colors whitespace-nowrap shrink-0 interactive-press"
            >
              <Plus size={16} /> Log Entry
            </button>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto custom-scrollbar">
          <div key={view} className="p-4 sm:p-6 md:p-8 max-w-7xl mx-auto space-y-6 pb-28 md:pb-12 animate-view-enter">
            {view === ViewState.HOME && (
              <div className="space-y-6">
                {user.budgetAlerts !== false && income > 0 && budgetUsagePct >= 80 && (
                  <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 flex items-center justify-between gap-4 animate-slide-down">
                    <div className="flex items-center gap-3">
                      <AlertCircle size={18} className="text-amber-600 dark:text-amber-400 shrink-0" />
                      <p className="text-xs sm:text-sm font-medium text-amber-900 dark:text-amber-200">
                        Budget notice: Expenses have reached{' '}
                        <span className="font-bold tabular-nums">{budgetUsagePct}%</span> of your income this month.
                      </p>
                    </div>
                  </div>
                )}

                {/* 3 KPI CARDS */}
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5">
                  <StatCard
                    delay={0}
                    className="sm:col-span-2 xl:col-span-1"
                    title="Net Balance"
                    amount={balance}
                    type="neutral"
                    currency={user.currency}
                    privacyMode={user.privacyMode}
                    subtitle={
                      income > 0
                        ? `Savings rate: ${savingsRate}% of income`
                        : `${monthlyTransactions.length} entries this month`
                    }
                  />
                  <StatCard
                    delay={60}
                    title="Total Income"
                    amount={income}
                    type="success"
                    currency={user.currency}
                    privacyMode={user.privacyMode}
                    subtitle={`${monthlyTransactions.filter((t) => t.type === TransactionType.INCOME).length} inflows`}
                  />
                  <StatCard
                    delay={120}
                    title="Total Expenses"
                    amount={expense}
                    type="danger"
                    currency={user.currency}
                    privacyMode={user.privacyMode}
                    subtitle={`${monthlyTransactions.filter((t) => t.type === TransactionType.EXPENSE).length} outflows`}
                  />
                </div>

                {/* MAIN GRID */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                  <div className="lg:col-span-2 space-y-6">
                    <GoalCard
                      income={income}
                      expense={expense}
                      currency={user.currency}
                      privacyMode={user.privacyMode}
                    />

                    {/* SPENDING BREAKDOWN CHART */}
                    {categoryBreakdown.length > 0 && (
                      <SurfaceCard delay={200} className="p-5 sm:p-6">
                        <div className="flex items-center justify-between mb-4">
                          <div>
                            <h3 className="text-base font-bold text-slate-900 dark:text-white">
                              Top Spending Categories
                            </h3>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {selectedDate.toLocaleString('default', { month: 'long', year: 'numeric' })}
                            </p>
                          </div>
                          <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                            {categoryBreakdown.length} categories
                          </span>
                        </div>
                        <div className="h-52 sm:h-56 w-full">
                          <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={categoryBreakdown} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" vertical={false} />
                              <XAxis
                                dataKey="name"
                                tick={{ fontSize: 11, fill: '#64748b' }}
                                axisLine={false}
                                tickLine={false}
                              />
                              <YAxis
                                tick={{ fontSize: 11, fill: '#64748b' }}
                                axisLine={false}
                                tickLine={false}
                                width={44}
                              />
                              <Tooltip
                                formatter={(val: number) =>
                                  user.privacyMode
                                    ? '••••'
                                    : `${CURRENCY_SYMBOLS[user.currency]}${val.toLocaleString()}`
                                }
                                contentStyle={{
                                  borderRadius: '12px',
                                  border: 'none',
                                  background: '#0f172a',
                                  color: '#fff',
                                  fontSize: '12px',
                                }}
                              />
                              <Bar dataKey="value" radius={[8, 8, 0, 0]}>
                                {categoryBreakdown.map((_, index) => (
                                  <Cell key={`cell-${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                                ))}
                              </Bar>
                            </BarChart>
                          </ResponsiveContainer>
                        </div>
                      </SurfaceCard>
                    )}

                    {/* LATEST ACTIVITY */}
                    <SurfaceCard delay={240} className="p-5 sm:p-6">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 mb-5 sm:mb-6">
                        <h3 className="text-base font-bold text-slate-900 dark:text-white">Latest Activity</h3>
                        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg w-full sm:w-auto">
                            {(['ALL', 'EXPENSE', 'INCOME'] as const).map((tab) => (
                              <button
                                key={tab}
                                onClick={() => setActivityFilter(tab)}
                                className={`flex-1 sm:flex-none px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                                  activityFilter === tab
                                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                                    : 'text-slate-600 dark:text-slate-400'
                                }`}
                              >
                                {tab === 'ALL' ? 'All' : tab === 'EXPENSE' ? 'Expenses' : 'Income'}
                              </button>
                            ))}
                          </div>
                          <div className="relative w-full sm:w-44">
                            <Search
                              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                              size={15}
                            />
                            <input
                              value={searchQuery}
                              onChange={(e) => setSearchQuery(e.target.value)}
                              placeholder="Search entries..."
                              className="pl-9 pr-3 py-2 sm:py-1.5 text-xs bg-slate-100 dark:bg-slate-800 rounded-lg outline-none focus:ring-2 ring-brand-500/30 w-full text-slate-900 dark:text-white"
                            />
                          </div>
                        </div>
                      </div>

                      <div className="divide-y divide-slate-100 dark:divide-slate-800">
                        {filteredTransactions.length === 0 ? (
                          <div className="py-12 text-center space-y-3">
                            <div className="w-12 h-12 bg-slate-100 dark:bg-slate-800 rounded-2xl flex items-center justify-center mx-auto text-slate-400">
                              <FileText size={22} />
                            </div>
                            <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
                              No transactions recorded for this view.
                            </p>
                            <button
                              onClick={() => setShowAddTxModal(true)}
                              className="px-4 py-2.5 bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold rounded-xl transition-colors interactive-press"
                            >
                              Log First Entry
                            </button>
                          </div>
                        ) : (
                          filteredTransactions.slice(0, 12).map((t, idx) => (
                            <div
                              key={t.id}
                              style={{ animationDelay: `${Math.min(idx * 30, 240)}ms` }}
                              className="flex items-center justify-between py-3.5 gap-3 sm:gap-4 group animate-stagger"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <div
                                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                                    t.type === TransactionType.INCOME
                                      ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-900/20 dark:text-emerald-400'
                                      : 'bg-rose-50 text-rose-600 dark:bg-rose-900/20 dark:text-rose-400'
                                  }`}
                                >
                                  {t.type === TransactionType.INCOME ? (
                                    <ArrowUpCircle size={18} />
                                  ) : (
                                    <ArrowDownCircle size={18} />
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <p className="font-semibold text-slate-900 dark:text-white text-sm truncate">
                                    {t.title}
                                  </p>
                                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                    {t.category} · {new Date(t.date).toLocaleDateString()}
                                    {t.notes ? ` · ${t.notes}` : ''}
                                  </p>
                                </div>
                              </div>
                              <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                                <span
                                  className={`font-bold text-sm tabular-nums ${
                                    t.type === TransactionType.INCOME
                                      ? 'text-emerald-600 dark:text-emerald-400'
                                      : 'text-slate-900 dark:text-white'
                                  }`}
                                >
                                  {t.type === TransactionType.EXPENSE ? '-' : '+'}
                                  <AnimatedNumber
                                    value={t.amount}
                                    currency={user.currency}
                                    privacyMode={user.privacyMode}
                                    precision={0}
                                  />
                                </span>
                                <button
                                  onClick={() => handleDeleteTx(t.id)}
                                  className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-900/20 transition-all opacity-100 sm:opacity-0 sm:group-hover:opacity-100 interactive-press"
                                  aria-label="Delete transaction"
                                >
                                  <Trash2 size={16} />
                                </button>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </SurfaceCard>
                  </div>

                  {/* RIGHT COLUMN */}
                  <div className="space-y-6">
                    <button
                      onClick={() => setShowAiChat(true)}
                      style={{ animationDelay: '180ms' }}
                      className="w-full text-left bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700/90 p-5 sm:p-6 rounded-2xl sm:rounded-3xl text-white border border-slate-800 dark:border-slate-700 interactive-card animate-stagger group"
                    >
                      <div className="bg-white/10 w-fit p-3 rounded-2xl mb-4">
                        <Bot className="text-indigo-300" size={24} />
                      </div>
                      <h3 className="text-lg sm:text-xl font-bold mb-2">AI Financial Advisor</h3>
                      <p className="text-slate-300 text-xs leading-relaxed mb-4">
                        Ask questions about your monthly cashflow, top spending categories, and savings rate.
                      </p>
                      <span className="text-xs font-semibold text-indigo-300 inline-flex items-center gap-1 group-hover:translate-x-1 transition-transform">
                        Open Assistant <ChevronRight size={14} />
                      </span>
                    </button>

                    <SurfaceCard delay={240} className="p-5 sm:p-6">
                      <h4 className="text-sm font-bold text-slate-900 dark:text-white mb-4 flex items-center gap-2">
                        <Sparkles size={16} className="text-brand-600" /> Monthly Snapshot
                      </h4>
                      <div className="space-y-3 text-xs">
                        <div className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-slate-800">
                          <span className="text-slate-500 dark:text-slate-400">Savings Rate</span>
                          <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                            {income > 0 ? `${savingsRate}%` : 'N/A'}
                          </span>
                        </div>
                        <div className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-slate-800">
                          <span className="text-slate-500 dark:text-slate-400">Top Expense</span>
                          <span className="font-bold text-slate-900 dark:text-white">
                            {categoryBreakdown[0]?.name || 'None yet'}
                          </span>
                        </div>
                        <div className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-slate-800">
                          <span className="text-slate-500 dark:text-slate-400">Entries Logged</span>
                          <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                            {monthlyTransactions.length}
                          </span>
                        </div>
                        <div className="flex items-center justify-between py-2">
                          <span className="text-slate-500 dark:text-slate-400">Cloud Storage</span>
                          <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                            Firebase Connected
                          </span>
                        </div>
                      </div>
                    </SurfaceCard>
                  </div>
                </div>
              </div>
            )}

            {view === ViewState.EXPENSES && (
              <div className="space-y-6">
                <StatCard
                  title="Total Expenses"
                  amount={expense}
                  type="danger"
                  currency={user.currency}
                  privacyMode={user.privacyMode}
                />
                <TransactionHistoryList
                  transactions={monthlyTransactions.filter((t) => t.type === TransactionType.EXPENSE)}
                  onDeleteTx={handleDeleteTx}
                  onAddClick={() => setShowAddTxModal(true)}
                  user={user}
                />
              </div>
            )}

            {view === ViewState.INCOME && (
              <div className="space-y-6">
                <StatCard
                  title="Total Income"
                  amount={income}
                  type="success"
                  currency={user.currency}
                  privacyMode={user.privacyMode}
                />
                <TransactionHistoryList
                  transactions={monthlyTransactions.filter((t) => t.type === TransactionType.INCOME)}
                  onDeleteTx={handleDeleteTx}
                  onAddClick={() => setShowAddTxModal(true)}
                  user={user}
                />
              </div>
            )}

            {view === ViewState.TOOLS && (
              <Tools currency={user.currency} userId={user.id} privacyMode={user.privacyMode} />
            )}

            {view === ViewState.INVESTMENTS && (
              <Investments currency={user.currency} privacyMode={user.privacyMode} />
            )}

            {view === ViewState.PROFILE && (
              <div className="max-w-4xl mx-auto space-y-6 pb-8">
                <SurfaceCard className="p-5 sm:p-8">
                  <h3 className="text-lg font-bold mb-6 flex items-center gap-2.5 text-slate-900 dark:text-white">
                    <UserCog size={20} className="text-brand-600" /> Profile &amp; Preferences
                  </h3>

                  <div className="space-y-6">
                    <div className="flex flex-col md:flex-row items-start md:items-center gap-5 sm:gap-6 p-4 sm:p-5 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-200/60 dark:border-slate-800">
                      <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-brand-600 flex items-center justify-center text-white font-bold text-2xl shrink-0">
                        {user.name.charAt(0).toUpperCase()}
                      </div>
                      <div className="flex-1 w-full space-y-4">
                        <div>
                          <label className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5 block">
                            Display Name
                          </label>
                          <div className="flex flex-col sm:flex-row gap-2.5">
                            <input
                              value={editName}
                              maxLength={100}
                              onChange={(e) => setEditName(e.target.value)}
                              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2.5 text-sm font-semibold outline-none focus:border-brand-500 flex-1 text-slate-900 dark:text-white min-h-[44px]"
                            />
                            <button
                              onClick={async () => {
                                const trimmed = editName.trim();
                                if (!trimmed) return;
                                const updated = { ...user, name: trimmed };
                                setUser(updated);
                                await fbUpdateProfile(user.id, updated);
                                showToast('Profile updated', 'success');
                              }}
                              className="px-4 py-2.5 bg-brand-600 hover:bg-brand-700 text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-2 whitespace-nowrap shrink-0 min-h-[44px] interactive-press"
                            >
                              <Save size={15} /> Save
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div>
                            <label className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5 block">
                              Currency
                            </label>
                            <select
                              value={user.currency}
                              onChange={async (e) => {
                                const newCurr = e.target.value as CurrencyCode;
                                const u = { ...user, currency: newCurr };
                                setUser(u);
                                await fbUpdateProfile(user.id, u);
                                showToast('Currency updated', 'info');
                              }}
                              className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-3.5 py-2.5 rounded-xl text-sm font-semibold outline-none focus:border-brand-500 text-slate-900 dark:text-white min-h-[44px]"
                            >
                              {Object.keys(CURRENCY_SYMBOLS).map((c) => (
                                <option key={c} value={c}>
                                  {c} ({CURRENCY_SYMBOLS[c as CurrencyCode]})
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5 block">
                              Appearance
                            </label>
                            <div className="flex p-1 bg-slate-200/70 dark:bg-slate-900 rounded-xl min-h-[44px]">
                              <button
                                onClick={async () => {
                                  const u = { ...user, theme: 'light' as Theme };
                                  setUser(u);
                                  await fbUpdateProfile(user.id, u);
                                }}
                                className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-semibold transition-colors ${
                                  user.theme === 'light'
                                    ? 'bg-white text-slate-900 shadow-sm'
                                    : 'text-slate-500'
                                }`}
                              >
                                <Sun size={15} /> Light
                              </button>
                              <button
                                onClick={async () => {
                                  const u = { ...user, theme: 'dark' as Theme };
                                  setUser(u);
                                  await fbUpdateProfile(user.id, u);
                                }}
                                className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-semibold transition-colors ${
                                  user.theme === 'dark'
                                    ? 'bg-slate-800 text-white shadow-sm'
                                    : 'text-slate-500'
                                }`}
                              >
                                <Moon size={15} /> Dark
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6">
                      <div className="p-5 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-slate-200/60 dark:border-slate-800 space-y-4">
                        <h4 className="text-xs font-bold text-slate-500 dark:text-slate-400 flex items-center gap-2">
                          <ShieldCheck size={15} /> Privacy &amp; Alerts
                        </h4>
                        <div className="flex items-center justify-between gap-4">
                          <div>
                            <p className="font-semibold text-sm text-slate-900 dark:text-white">Privacy Shield</p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">Mask financial balances</p>
                          </div>
                          <button
                            onClick={async () => {
                              const u = { ...user, privacyMode: !user.privacyMode };
                              setUser(u);
                              await fbUpdateProfile(user.id, u);
                            }}
                            className={`w-12 h-7 rounded-full transition-colors relative shrink-0 ${
                              user.privacyMode ? 'bg-brand-600' : 'bg-slate-300 dark:bg-slate-700'
                            }`}
                            aria-label="Toggle privacy mode"
                          >
                            <div
                              className={`absolute top-1 left-1 w-5 h-5 bg-white rounded-full shadow transition-transform ${
                                user.privacyMode ? 'translate-x-5' : ''
                              }`}
                            />
                          </button>
                        </div>

                        <div className="flex items-center justify-between gap-4">
                          <div>
                            <p className="font-semibold text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
                              <Bell size={14} /> Budget Warning
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              Alert when spending exceeds 80% of income
                            </p>
                          </div>
                          <button
                            onClick={async () => {
                              const u = { ...user, budgetAlerts: !(user.budgetAlerts ?? true) };
                              setUser(u);
                              await fbUpdateProfile(user.id, u);
                            }}
                            className={`w-12 h-7 rounded-full transition-colors relative shrink-0 ${
                              user.budgetAlerts !== false
                                ? 'bg-brand-600'
                                : 'bg-slate-300 dark:bg-slate-700'
                            }`}
                            aria-label="Toggle budget warnings"
                          >
                            <div
                              className={`absolute top-1 left-1 w-5 h-5 bg-white rounded-full shadow transition-transform ${
                                user.budgetAlerts !== false ? 'translate-x-5' : ''
                              }`}
                            />
                          </button>
                        </div>
                      </div>

                      <div className="p-5 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-slate-200/60 dark:border-slate-800 space-y-3">
                        <h4 className="text-xs font-bold text-slate-500 dark:text-slate-400 flex items-center gap-2">
                          <Cloud size={15} /> Firebase Cloud Status
                        </h4>
                        <div className="text-xs space-y-2 text-slate-600 dark:text-slate-300">
                          <div className="flex justify-between gap-2">
                            <span>Google Account</span>
                            <span className="font-semibold text-slate-900 dark:text-white truncate max-w-[180px]">
                              {user.email}
                            </span>
                          </div>
                          <div className="flex justify-between gap-2">
                            <span>Synced Transactions</span>
                            <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                              {transactions.length}
                            </span>
                          </div>
                        </div>
                        <button
                          onClick={handleRefreshSync}
                          disabled={syncing}
                          className="w-full mt-2 py-2.5 px-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors min-h-[42px] interactive-press"
                        >
                          <RefreshCw size={14} className={syncing ? 'animate-spin' : ''} />
                          {syncing ? 'Syncing…' : 'Sync with Firestore'}
                        </button>
                      </div>
                    </div>

                    <div className="p-5 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-slate-200/60 dark:border-slate-800 space-y-3">
                      <h4 className="text-xs font-bold text-slate-500 dark:text-slate-400 flex items-center gap-2">
                        <Database size={15} /> Data Management
                      </h4>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <button
                          onClick={handleExportCSV}
                          className="flex items-center justify-center gap-2 py-3 px-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl text-xs font-semibold hover:border-brand-500 transition-colors min-h-[44px] interactive-press"
                        >
                          <FileSpreadsheet size={16} className="text-brand-600" /> Export CSV
                        </button>
                        <button
                          onClick={handleExportBackup}
                          className="flex items-center justify-center gap-2 py-3 px-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl text-xs font-semibold hover:border-emerald-500 transition-colors min-h-[44px] interactive-press"
                        >
                          <HardDrive size={16} className="text-emerald-600" /> Download JSON
                        </button>
                        <button
                          onClick={handlePurgeAll}
                          className="flex items-center justify-center gap-2 py-3 px-4 bg-rose-50 dark:bg-rose-900/20 border border-rose-200 dark:border-rose-900/40 text-rose-600 dark:text-rose-400 rounded-xl text-xs font-semibold hover:bg-rose-100 dark:hover:bg-rose-900/40 transition-colors min-h-[44px] interactive-press"
                        >
                          <Trash2 size={16} /> Clear All Data
                        </button>
                      </div>
                    </div>
                  </div>
                </SurfaceCard>
              </div>
            )}
          </div>
        </main>

        {/* AI CHAT MODAL */}
        {showAiChat && (
          <div
            className="fixed inset-0 z-[60] bg-slate-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-6 animate-fade-in"
            onClick={(e) => {
              if (e.target === e.currentTarget) setShowAiChat(false);
            }}
          >
            <div className="bg-white dark:bg-slate-900 w-full sm:max-w-2xl h-[88dvh] sm:h-[620px] rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden animate-slide-up border border-slate-200 dark:border-slate-800">
              <div className="p-4 sm:p-5 bg-slate-900 text-white flex justify-between items-center border-b border-slate-800">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 bg-brand-600 rounded-xl">
                    <Bot size={20} />
                  </div>
                  <div>
                    <h3 className="font-bold text-sm sm:text-base">AI Financial Advisor</h3>
                    <p className="text-xs text-slate-400">Powered by Gemini · Live Financial Context</p>
                  </div>
                </div>
                <button
                  onClick={() => setShowAiChat(false)}
                  className="p-2 rounded-xl hover:bg-white/10 transition-colors min-w-[44px] min-h-[44px] flex items-center justify-center"
                  aria-label="Close AI Advisor"
                >
                  <X size={20} />
                </button>
              </div>

              <div className="flex-1 p-4 sm:p-6 overflow-y-auto bg-slate-50 dark:bg-slate-950 custom-scrollbar space-y-4">
                {chatResponse ? (
                  <div className="space-y-4">
                    <div className="flex justify-end animate-slide-up">
                      <div className="bg-brand-600 text-white px-4 py-3 rounded-2xl rounded-tr-sm max-w-[85%] text-sm font-medium">
                        {chatQuery}
                      </div>
                    </div>
                    <div className="flex justify-start gap-3 animate-stagger" style={{ animationDelay: '80ms' }}>
                      <div className="w-8 h-8 rounded-xl bg-slate-900 dark:bg-brand-600 flex items-center justify-center shrink-0 mt-1 text-white">
                        <Bot size={16} />
                      </div>
                      <div className="bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-2xl rounded-tl-sm max-w-[90%] border border-slate-200 dark:border-slate-800">
                        <SafeFormattedText text={chatResponse} />
                      </div>
                    </div>
                    <div className="flex justify-center pt-4">
                      <button
                        onClick={() => {
                          setChatResponse('');
                          setChatQuery('');
                        }}
                        className="flex items-center gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 px-4 py-2.5 rounded-xl font-semibold text-xs hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors interactive-press"
                      >
                        <RefreshCw size={14} /> Ask Another Question
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="h-full flex flex-col items-center justify-center text-center px-3">
                    <div className="p-4 bg-brand-50 dark:bg-brand-900/20 rounded-2xl mb-4 text-brand-600">
                      <Bot size={36} />
                    </div>
                    <h4 className="font-bold text-lg text-slate-900 dark:text-white mb-1">
                      Ask about your finances
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mb-6">
                      Get a monthly financial health summary, spending tips, or savings advice based on your synced ledger.
                    </p>
                    <div className="flex flex-wrap justify-center gap-2">
                      {[
                        'Give me a monthly summary',
                        'Where can I reduce spending?',
                        'How is my savings rate?',
                      ].map((suggestion) => (
                        <button
                          key={suggestion}
                          onClick={() => setChatQuery(suggestion)}
                          className="px-3.5 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-300 hover:border-brand-500 transition-colors interactive-press"
                        >
                          {suggestion}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {!chatResponse && (
                <div className="p-3.5 sm:p-4 pb-safe bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800">
                  <div className="relative flex items-center gap-2">
                    <input
                      autoFocus
                      value={chatQuery}
                      onChange={(e) => setChatQuery(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleAskAi()}
                      placeholder="Ask for financial advice..."
                      className="w-full bg-slate-100 dark:bg-slate-800 rounded-xl px-4 py-3 pr-14 text-sm outline-none focus:ring-2 ring-brand-500/30 text-slate-900 dark:text-white"
                      disabled={chatLoading}
                    />
                    <button
                      onClick={handleAskAi}
                      disabled={chatLoading || !chatQuery.trim()}
                      className="absolute right-1.5 p-2.5 bg-brand-600 text-white rounded-lg hover:bg-brand-700 disabled:opacity-50 transition-colors interactive-press"
                      aria-label="Send question"
                    >
                      {chatLoading ? <Loader2 className="animate-spin" size={18} /> : <ArrowUpCircle size={18} />}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ADD TRANSACTION MODAL */}
        {showAddTxModal && (
          <div
            className="fixed inset-0 z-[70] bg-slate-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fade-in"
            onClick={(e) => {
              if (e.target === e.currentTarget) setShowAddTxModal(false);
            }}
          >
            <div className="bg-white dark:bg-slate-900 w-full sm:max-w-lg max-h-[90dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl shadow-2xl p-5 sm:p-8 pb-safe animate-slide-up sm:animate-scale-up border border-slate-200 dark:border-slate-800 relative">
              <button
                onClick={() => setShowAddTxModal(false)}
                className="absolute top-4 right-4 p-2 text-slate-400 hover:text-slate-700 dark:hover:text-white transition-colors min-w-[44px] min-h-[44px] flex items-center justify-center"
                aria-label="Close modal"
              >
                <X size={20} />
              </button>
              <h3 className="text-lg sm:text-xl font-bold mb-5 flex items-center gap-2 text-slate-900 dark:text-white pr-10">
                <Plus className="text-brand-600" size={20} /> Log Transaction
              </h3>
              <AddTransactionForm onAdd={handleAddTx} user={user} defaultDate={selectedDate} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

// --- TRANSACTION LIST ---

const TransactionHistoryList = ({
  transactions,
  onDeleteTx,
  onAddClick,
  user,
}: {
  transactions: Transaction[];
  onDeleteTx: (id: string) => void;
  onAddClick: () => void;
  user: UserProfile;
}) => (
  <SurfaceCard className="p-5 sm:p-6">
    <div className="flex items-center justify-between mb-5 sm:mb-6">
      <h3 className="text-base font-bold text-slate-900 dark:text-white">Transaction History</h3>
      <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
        {transactions.length} items
      </span>
    </div>
    <div className="divide-y divide-slate-100 dark:divide-slate-800">
      {transactions.length === 0 ? (
        <div className="py-12 text-center space-y-3">
          <p className="text-sm text-slate-500 dark:text-slate-400">No entries recorded for this period.</p>
          <button
            onClick={onAddClick}
            className="px-4 py-2.5 bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold rounded-xl transition-colors interactive-press"
          >
            Log First Entry
          </button>
        </div>
      ) : (
        transactions.map((t: Transaction, idx: number) => (
          <div
            key={t.id}
            style={{ animationDelay: `${Math.min(idx * 25, 220)}ms` }}
            className="flex items-center justify-between py-3.5 gap-3 sm:gap-4 group animate-stagger"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  t.type === TransactionType.INCOME
                    ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-900/20 dark:text-emerald-400'
                    : 'bg-rose-50 text-rose-600 dark:bg-rose-900/20 dark:text-rose-400'
                }`}
              >
                {t.type === TransactionType.INCOME ? (
                  <ArrowUpCircle size={18} />
                ) : (
                  <ArrowDownCircle size={18} />
                )}
              </div>
              <div className="min-w-0">
                <p className="font-semibold text-slate-900 dark:text-white text-sm truncate">{t.title}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {t.category} · {new Date(t.date).toLocaleDateString()}
                  {t.notes ? ` · ${t.notes}` : ''}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              <span
                className={`font-bold text-sm tabular-nums ${
                  t.type === TransactionType.INCOME
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-slate-900 dark:text-white'
                }`}
              >
                {t.type === TransactionType.EXPENSE ? '-' : '+'}
                <AnimatedNumber
                  value={t.amount}
                  currency={user.currency}
                  privacyMode={user.privacyMode}
                  precision={0}
                />
              </span>
              <button
                onClick={() => onDeleteTx(t.id)}
                className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-900/20 transition-all opacity-100 sm:opacity-0 sm:group-hover:opacity-100 interactive-press"
                aria-label="Delete transaction"
              >
                <Trash2 size={16} />
              </button>
            </div>
          </div>
        ))
      )}
    </div>
  </SurfaceCard>
);

// --- ADD TRANSACTION FORM ---

const AddTransactionForm = ({
  onAdd,
  user,
  defaultDate,
}: {
  onAdd: (
    title: string,
    amount: number,
    type: TransactionType,
    category: string,
    date: string,
    notes: string
  ) => void;
  user: UserProfile;
  defaultDate: Date;
}) => {
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [type, setType] = useState<TransactionType>(TransactionType.EXPENSE);
  const [category, setCategory] = useState<string>(EXPENSE_CATEGORIES[0]);
  const [date, setDate] = useState(() => {
    const now = new Date();
    const useDate =
      now.getMonth() === defaultDate.getMonth() && now.getFullYear() === defaultDate.getFullYear()
        ? now
        : defaultDate;
    return useDate.toISOString().split('T')[0];
  });
  const [notes, setNotes] = useState('');

  const availableCategories = type === TransactionType.INCOME ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  useEffect(() => {
    setCategory(availableCategories[0]);
  }, [type]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amtValue = parseFloat(amount);
    if (!title.trim() || isNaN(amtValue) || amtValue <= 0) return;
    onAdd(title, amtValue, type, category, date, notes);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="flex p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
        <button
          type="button"
          onClick={() => setType(TransactionType.EXPENSE)}
          className={`flex-1 py-2.5 rounded-lg font-semibold text-xs transition-colors min-h-[40px] ${
            type === TransactionType.EXPENSE
              ? 'bg-white dark:bg-slate-900 shadow-sm text-rose-600 dark:text-rose-400'
              : 'text-slate-500'
          }`}
        >
          Expense
        </button>
        <button
          type="button"
          onClick={() => setType(TransactionType.INCOME)}
          className={`flex-1 py-2.5 rounded-lg font-semibold text-xs transition-colors min-h-[40px] ${
            type === TransactionType.INCOME
              ? 'bg-white dark:bg-slate-900 shadow-sm text-emerald-600 dark:text-emerald-400'
              : 'text-slate-500'
          }`}
        >
          Income
        </button>
      </div>

      <div>
        <label className="text-xs font-semibold text-slate-500 dark:text-slate-400 block mb-1.5">
          Description
        </label>
        <input
          value={title}
          maxLength={120}
          required
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Rent, Salary, Dinner..."
          className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-4 py-3 rounded-xl text-sm font-medium outline-none focus:border-brand-500 text-slate-900 dark:text-white"
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="text-xs font-semibold text-slate-500 dark:text-slate-400 block mb-1.5">
            Amount
          </label>
          <div className="relative">
            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-bold text-slate-400 text-sm">
              {CURRENCY_SYMBOLS[user.currency]}
            </span>
            <input
              type="number"
              step="any"
              min="0.01"
              max="1000000000"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-4 py-3 pl-8 rounded-xl text-sm font-bold tabular-nums outline-none focus:border-brand-500 text-slate-900 dark:text-white"
            />
          </div>
        </div>
        <div>
          <label className="text-xs font-semibold text-slate-500 dark:text-slate-400 block mb-1.5">
            Date
          </label>
          <input
            type="date"
            required
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3.5 py-3 rounded-xl text-sm font-medium outline-none focus:border-brand-500 text-slate-900 dark:text-white"
          />
        </div>
      </div>

      <div>
        <label className="text-xs font-semibold text-slate-500 dark:text-slate-400 block mb-1.5">
          Category
        </label>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-4 py-3 rounded-xl text-sm font-medium outline-none focus:border-brand-500 text-slate-900 dark:text-white"
        >
          {availableCategories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="text-xs font-semibold text-slate-500 dark:text-slate-400 block mb-1.5">
          Optional Notes
        </label>
        <textarea
          value={notes}
          maxLength={500}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Any additional details..."
          className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-4 py-3 rounded-xl text-sm outline-none focus:border-brand-500 text-slate-900 dark:text-white resize-none h-20"
        />
      </div>

      <button
        type="submit"
        className="w-full bg-brand-600 hover:bg-brand-700 text-white py-3.5 rounded-xl font-semibold text-sm transition-colors min-h-[44px] interactive-press"
      >
        Save Entry
      </button>
    </form>
  );
};

// --- AUTH SCREEN (GOOGLE SIGN-IN) ---

const AuthScreen = ({ onLogin }: { onLogin: (user: UserProfile) => void }) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGoogleLogin = async () => {
    setLoading(true);
    setError(null);
    const { user, error: loginError } = await fbLoginWithGoogle();
    if (user) {
      onLogin(user);
    } else if (loginError) {
      setError(loginError);
    }
    setLoading(false);
  };

  return (
    <div className="min-h-[100dvh] bg-slate-950 text-slate-100 flex items-center justify-center p-4 sm:p-6 font-sans">
      <div className="max-w-4xl w-full grid grid-cols-1 md:grid-cols-2 bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden shadow-2xl animate-scale-up">
        <div className="p-6 sm:p-8 md:p-10 flex flex-col justify-between bg-gradient-to-br from-brand-600 to-indigo-800 text-white">
          <div className="flex items-center gap-3 animate-stagger">
            <div className="p-2.5 bg-white/15 rounded-xl">
              <Wallet size={22} />
            </div>
            <span className="text-lg font-extrabold tracking-tight">Money Master Pro</span>
          </div>

          <div className="my-6 sm:my-8 space-y-3 sm:space-y-4 animate-stagger" style={{ animationDelay: '60ms' }}>
            <h1 className="text-2xl sm:text-3xl font-extrabold leading-tight tracking-tight">
              Personal wealth, unified in real time.
            </h1>
            <p className="text-sm text-indigo-100 leading-relaxed">
              Track income and expenses, plan investments, and get tailored financial insights backed by Firebase cloud sync.
            </p>
          </div>

          <div className="space-y-2.5 text-xs text-indigo-100 animate-stagger" style={{ animationDelay: '120ms' }}>
            <div className="flex items-center gap-2">
              <CheckCircle2 size={15} className="text-emerald-300 shrink-0" />
              <span>Real-time Firestore multi-device sync</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 size={15} className="text-emerald-300 shrink-0" />
              <span>32+ built-in wealth &amp; loan calculators</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 size={15} className="text-emerald-300 shrink-0" />
              <span>AI-powered cashflow &amp; budget advisor</span>
            </div>
          </div>
        </div>

        <div className="p-6 sm:p-8 md:p-10 flex flex-col justify-center animate-stagger" style={{ animationDelay: '90ms' }}>
          <h2 className="text-xl sm:text-2xl font-bold text-white mb-2">Sign in to your account</h2>
          <p className="text-sm text-slate-400 mb-6 sm:mb-8">
            Continue securely with your Google account to access your dashboard.
          </p>

          <button
            onClick={handleGoogleLogin}
            disabled={loading}
            className="w-full bg-white hover:bg-slate-100 text-slate-900 font-semibold py-3.5 px-5 rounded-xl flex items-center justify-center gap-3 transition-colors disabled:opacity-50 min-h-[48px] interactive-press"
          >
            {loading ? (
              <Loader2 className="animate-spin" size={20} />
            ) : (
              <>
                <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  />
                </svg>
                <span>Continue with Google</span>
              </>
            )}
          </button>

          {error && (
            <div className="mt-4 p-3.5 bg-rose-500/15 border border-rose-500/30 text-rose-200 rounded-xl text-xs font-medium flex items-start gap-2 animate-fade-in">
              <AlertCircle size={16} className="shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <p className="text-xs text-slate-500 mt-6 sm:mt-8">
            Your financial records are encrypted in transit and stored privately in your Firebase Firestore workspace.
          </p>
        </div>
      </div>
    </div>
  );
};

const App = () => (
  <ErrorBoundary>
    <MoneyMasterApp />
  </ErrorBoundary>
);

export default App;
