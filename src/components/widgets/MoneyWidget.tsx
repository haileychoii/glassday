/**
 * ============================================================
 * [Figma Mapping] Dashboard / Money Widget + Finance Detail
 * ============================================================
 *
 * 터치 영역 (gd-hit-target):
 *   본문의 작은 버튼(money-section-tab, money-pill, 본문 안의 money-icon-button(헤더의 전체보기 버튼은 제외))에는 className에 "gd-hit-target"을 붙였다.
 *   이 클래스는 src/styles/foundation/design-tokens.css 맨 아래에 정의돼 있고,
 *   손가락 기기(@media pointer: coarse)에서만 ::after로 투명한 44×44px 터치 영역을 깐다.
 *   보이는 크기·여백은 그대로라서 레이아웃은 바뀌지 않는다.
 *   위젯 헤더 버튼(추가·전체보기)은 공통 프레임 소관이라 여기서 붙이지 않았다.
 *
 * 화면 역할:
 * - Grid 안의 기본 위젯 본문에서 Overview, Spending, Wishlist, Recurring 전체 기능을 제공한다.
 * - 지출 항목을 누르면 같은 Spending 흐름 아래에 inline editor가 열리고 별도 floating 창은 쓰지 않는다.
 *
 * 연결:
 * - Renderer: DashboardGrid (WidgetId: money, legacy alias: wealth)
 * - Types: src/types/money.ts
 * - Domain helpers/migration: src/components/widgets/money/moneyUtils.ts
 * - Persistence: useLocalStorage / glassday.money
 * - Style: src/styles/widgets/money.css + theme/responsive overrides
 *
 * Data relation:
 * - Wishlist Purchased action은 MoneyTransaction을 생성하고 transactionId/wishlistItemId로
 *   두 record를 연결한다. chart/total/list는 같은 transactions 배열에서 파생된다.
 *
 * Figma 구조:
 * - Inline Detail: Section Tabs + Overview/Spending/Wishlist/Recurring Variant
 * - Inline Edit: Spending row -> Expense Editor
 * - Overlay states: Wishlist purchase confirmation only
 * ============================================================
 */
import { useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, FormEvent } from "react";
import { createPortal } from "react-dom";
import {
  AlertCircle,
  AlertTriangle,
  CalendarDays,
  Check,
  ExternalLink,
  Maximize2,
  Minimize2,
  Heart,
  Pencil,
  PiggyBank,
  Plus,
  ReceiptText,
  Repeat,
  ShoppingBag,
  Trash2,
  Wallet,
  X,
} from "lucide-react";

import { GlassCard } from "../glass/GlassCard";
import { useLocalStorage } from "../../hooks/useLocalStorage";
import { cn } from "../../lib/utils";
import type {
  MoneyCategory,
  MoneyCategoryDefinition,
  MoneyChannel,
  MoneyData,
  MoneyExpenseType,
  MoneyQuickTemplate,
  MoneyRecurringExpense,
  MoneyRecurringUnit,
  MoneySection,
  MoneySpendingView,
  MoneyStorageShape,
  MoneyTransaction,
  MoneyWishlistItem,
  MoneyWishlistStatus,
  MoneyWishlistView,
} from "../../types/money";
import {
  createId,
  createTransactionFromWishlist,
  defaultMoneyData,
  filterTransactionsByView,
  filterWishlistByView,
  formatWon,
  getBudgetPercentage,
  getCategoryBreakdown,
  getCategoryDefinition,
  getMonthLabel,
  getStoreBreakdown,
  getSubcategories,
  getTotalAmount,
  groupTransactionsByDate,
  getActiveMoneyCategories,
  setActiveMoneyCategories,
  moneyCategoryColorPalette,
  moneyStoreDefaults,
  normalizeMoneyHashtags,
  normalizeMoneyLabel,
  normalizeMoneyData,
  parseMoneyAmount,
  spendingViews,
  touchMoneyData,
  wishlistViews,
} from "./money/moneyUtils";

/* Form Draft는 UI-only state다. 빈 number input을 유지하기 위해 문자열로 편집하고
   submit handler에서만 domain number로 변환한다. */
type ExpenseDraft = {
  name: string;
  amount: string;
  date: string;
  category: MoneyCategory;
  subcategory: string;
  store: string;
  channel: MoneyChannel;
  expenseType: MoneyExpenseType;
  hashtags: string;
  note: string;
};

type WishlistDraft = {
  name: string;
  reason: string;
  need: string;
  expectedPrice: string;
  category: MoneyCategory;
  subcategory: string;
  store: string;
  url: string;
  images: string;
  status: MoneyWishlistStatus;
};

type RecurringDraft = {
  name: string;
  amount: string;
  category: MoneyCategory;
  subcategory: string;
  billingDay: string;
  active: boolean;
  /** 첫 결제일 (date input 값) */
  startDate: string;
  /** "매 N" 의 N (문자열로 편집) */
  intervalCount: string;
  intervalUnit: MoneyRecurringUnit;
};

type PurchaseDraft = {
  actualPrice: string;
  purchasedDate: string;
  store: string;
  category: MoneyCategory;
  subcategory: string;
};

type MoneyPeriodPreset = "month" | "week" | "two-weeks" | "today" | "custom";

type MoneyDateRange = {
  start: string;
  end: string;
  label: string;
};

type MoneyDisplayTransaction = MoneyTransaction & {
  /**
   * Virtual row generated from a recurring expense for the selected period.
   * It is not persisted as a transaction, so deleting/editing it should route
   * users to Recurring instead. / 반복 지출은 기간 조회 시점에만 만들어지는
   * 표시용 행이며 localStorage transaction으로 복제하지 않는다.
   */
  isRecurringProjection?: boolean;
  recurringExpenseId?: string;
};

const todayInput = () => new Date().toISOString().slice(0, 10);

const parseInputDate = (value: string) => {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
};

const formatInputDate = (date: Date) => {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const addDays = (date: Date, days: number) => {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
};

const getMonthRangeFromDate = (date: Date): MoneyDateRange => {
  const start = new Date(date.getFullYear(), date.getMonth(), 1);
  const end = new Date(date.getFullYear(), date.getMonth() + 1, 0);

  return {
    start: formatInputDate(start),
    end: formatInputDate(end),
    label: getMonthLabel(formatInputDate(start).slice(0, 7)),
  };
};

const getWeekStart = (date: Date) => {
  const day = date.getDay();
  const mondayOffset = day === 0 ? -6 : 1 - day;
  return addDays(date, mondayOffset);
};

const getMoneyPeriodRange = (
  preset: MoneyPeriodPreset,
  customStart: string,
  customEnd: string
): MoneyDateRange => {
  const today = parseInputDate(todayInput());

  if (preset === "today") {
    const date = formatInputDate(today);
    return { start: date, end: date, label: "Today" };
  }

  if (preset === "week") {
    const start = getWeekStart(today);
    const end = addDays(start, 6);
    return {
      start: formatInputDate(start),
      end: formatInputDate(end),
      label: "This week",
    };
  }

  if (preset === "two-weeks") {
    const end = today;
    const start = addDays(today, -13);
    return {
      start: formatInputDate(start),
      end: formatInputDate(end),
      label: "Last 2 weeks",
    };
  }

  if (preset === "custom") {
    const safeStart = customStart || todayInput();
    const safeEnd = customEnd || safeStart;
    const [start, end] =
      safeStart <= safeEnd ? [safeStart, safeEnd] : [safeEnd, safeStart];

    return {
      start,
      end,
      label: `${start} - ${end}`,
    };
  }

  return getMonthRangeFromDate(today);
};

const getPreviousMoneyRange = (range: MoneyDateRange): MoneyDateRange => {
  const startDate = parseInputDate(range.start);
  const endDate = parseInputDate(range.end);
  const dayCount =
    Math.floor(
      (endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24)
    ) + 1;
  const previousEnd = addDays(startDate, -1);
  const previousStart = addDays(previousEnd, -(dayCount - 1));

  return {
    start: formatInputDate(previousStart),
    end: formatInputDate(previousEnd),
    label: "Previous period",
  };
};

const getTransactionsForRange = (
  transactions: MoneyTransaction[],
  range: MoneyDateRange
) => {
  return transactions.filter(
    (transaction) => transaction.date >= range.start && transaction.date <= range.end
  );
};

const getRecurringProjectionDate = (
  year: number,
  monthIndex: number,
  billingDay: number
) => {
  const lastDay = new Date(year, monthIndex + 1, 0).getDate();
  return formatInputDate(new Date(year, monthIndex, Math.min(billingDay, lastDay)));
};

/* ── 반복 주기 계산 ───────────────────────────────────────────
   반복 지출 하나가 [start, end] 기간 안에서 실제로 결제되는 날짜 목록.
   - 월/년 주기: 첫 결제일의 달부터 N개월(또는 N년)씩 건너뛰며 billingDay 일.
     (31일인데 그 달이 30일까지면 30일로 당긴다)
   - 일/주 주기: 첫 결제일부터 N일(또는 N×7일)씩 더한다.
   - startDate 가 없는 예전 데이터: "매월 billingDay 일" 로 본다. */
const getRecurringOccurrences = (
  item: MoneyRecurringExpense,
  start: string,
  end: string
): string[] => {
  const unit = item.intervalUnit ?? "month";
  const every = Math.max(1, item.intervalCount ?? 1);
  const dates: string[] = [];
  const startDate = parseInputDate(start);
  const endDate = parseInputDate(end);

  if (unit === "day" || unit === "week") {
    const step = every * (unit === "week" ? 7 : 1);
    let cursor = parseInputDate(item.startDate ?? start);
    if (cursor < startDate) {
      const daysBehind = Math.floor((startDate.getTime() - cursor.getTime()) / 86400000);
      cursor = addDays(cursor, Math.floor(daysBehind / step) * step);
    }
    for (; cursor <= endDate; cursor = addDays(cursor, step)) {
      const date = formatInputDate(cursor);
      if (date >= start && date <= end) dates.push(date);
    }
    return dates;
  }

  const monthStep = unit === "year" ? every * 12 : every;
  const anchor = item.startDate ? parseInputDate(item.startDate) : startDate;
  const anchorIndex = anchor.getFullYear() * 12 + anchor.getMonth();
  const startIndex = startDate.getFullYear() * 12 + startDate.getMonth();
  const endIndex = endDate.getFullYear() * 12 + endDate.getMonth();
  let index =
    startIndex <= anchorIndex
      ? anchorIndex
      : anchorIndex + Math.floor((startIndex - anchorIndex) / monthStep) * monthStep;
  for (; index <= endIndex; index += monthStep) {
    const date = getRecurringProjectionDate(
      Math.floor(index / 12),
      index % 12,
      item.billingDay
    );
    if (date >= start && date <= end && (!item.startDate || date >= item.startDate)) {
      dates.push(date);
    }
  }
  return dates;
};

/* 반복 지출 행에 보여줄 주기 문구. 예: "Monthly · day 10", "Every 2 weeks · from 2026-12-03" */
const unitLabels: Record<MoneyRecurringUnit, [string, string]> = {
  day: ["Daily", "days"],
  week: ["Weekly", "weeks"],
  month: ["Monthly", "months"],
  year: ["Yearly", "years"],
};

const getRecurringScheduleLabel = (item: MoneyRecurringExpense) => {
  const unit = item.intervalUnit ?? "month";
  const every = Math.max(1, item.intervalCount ?? 1);
  const cycle = every === 1 ? unitLabels[unit][0] : `Every ${every} ${unitLabels[unit][1]}`;
  if (unit === "month") return `${cycle} · day ${item.billingDay}`;
  if (unit === "year" && item.startDate) return `${cycle} · ${item.startDate.slice(5)}`;
  return item.startDate ? `${cycle} · from ${item.startDate}` : cycle;
};

/* 다음 결제일 (오늘 포함, 2년 안에서 찾는다). 없으면 null */
const getNextRecurringDate = (item: MoneyRecurringExpense) => {
  const today = todayInput();
  return (
    getRecurringOccurrences(item, today, formatInputDate(addDays(parseInputDate(today), 730)))[0] ??
    null
  );
};

/* [Figma] Recurring / Schedule Fields — 추가 폼과 편집 폼이 같이 쓰는 주기 입력 묶음
   [First payment (date)]  [Every (N)] [day/week/month/year ▾]
   CSS: .money-schedule-fields (src/styles/widgets/money.css "8. Recurring") */
const RecurringScheduleFields = ({
  startDate,
  intervalCount,
  intervalUnit,
  onChange,
}: {
  startDate: string;
  intervalCount: string;
  intervalUnit: MoneyRecurringUnit;
  onChange: (patch: {
    startDate?: string;
    intervalCount?: string;
    intervalUnit?: MoneyRecurringUnit;
  }) => void;
}) => (
  <>
    <label>
      <span>First payment</span>
      <input
        type="date"
        value={startDate}
        onChange={(event) => onChange({ startDate: event.target.value })}
      />
    </label>
    <label>
      <span>Repeats every</span>
      <div className="money-schedule-fields">
        <input
          type="number"
          inputMode="numeric"
          min={1}
          max={365}
          value={intervalCount}
          onChange={(event) => onChange({ intervalCount: event.target.value })}
          aria-label="Interval count"
        />
        <select
          value={intervalUnit}
          onChange={(event) =>
            onChange({ intervalUnit: event.target.value as MoneyRecurringUnit })
          }
          aria-label="Interval unit"
        >
          <option value="day">day(s)</option>
          <option value="week">week(s)</option>
          <option value="month">month(s)</option>
          <option value="year">year(s)</option>
        </select>
      </div>
    </label>
  </>
);

const hasMatchingManualFixedExpense = (
  transactions: MoneyTransaction[],
  recurring: MoneyRecurringExpense,
  date: string
) => {
  return transactions.some(
    (transaction) =>
      transaction.date === date &&
      transaction.name === recurring.name &&
      transaction.amount === recurring.amount &&
      transaction.category === recurring.category &&
      (transaction.subcategory ?? "") === (recurring.subcategory ?? "") &&
      transaction.expenseType === "fixed"
  );
};

const projectRecurringTransactions = (
  recurringItems: MoneyRecurringExpense[],
  transactions: MoneyTransaction[],
  range: MoneyDateRange
): MoneyDisplayTransaction[] => {
  const projections: MoneyDisplayTransaction[] = [];

  recurringItems
    .filter((item) => item.active)
    .forEach((item) => {
      /* 이 반복 지출이 range 안에서 결제되는 날짜들 (주기 규칙: getRecurringOccurrences) */
      getRecurringOccurrences(item, range.start, range.end).forEach((date) => {
        if (hasMatchingManualFixedExpense(transactions, item, date)) return;

        projections.push({
          id: `money-recurring-projection-${item.id}-${date}`,
          name: item.name,
          amount: item.amount,
          date,
          category: item.category,
          subcategory: item.subcategory,
          store: "Recurring",
          channel: "offline",
          expenseType: "fixed",
          note: "Projected from recurring fixed cost",
          createdAt: date,
          updatedAt: date,
          isRecurringProjection: true,
          recurringExpenseId: item.id,
        });
      });
    });

  return projections;
};

const getMoneyTransactionsForRange = (
  transactions: MoneyTransaction[],
  recurringItems: MoneyRecurringExpense[],
  range: MoneyDateRange
): MoneyDisplayTransaction[] => {
  return [
    ...getTransactionsForRange(transactions, range),
    ...projectRecurringTransactions(recurringItems, transactions, range),
  ];
};

const moneyPeriodOptions: Array<{
  id: MoneyPeriodPreset;
  label: string;
}> = [
  { id: "month", label: "This month" },
  { id: "week", label: "This week" },
  { id: "two-weeks", label: "Last 2 weeks" },
  { id: "today", label: "Today" },
  { id: "custom", label: "Custom" },
];

const createDefaultExpenseDraft = (): ExpenseDraft => ({
  name: "",
  amount: "",
  date: todayInput(),
  category: "Food",
  subcategory: "Lunch",
  store: "Offline",
  channel: "offline",
  expenseType: "variable",
  hashtags: "",
  note: "",
});

const createDefaultWishlistDraft = (): WishlistDraft => ({
  name: "",
  reason: "",
  need: "3",
  expectedPrice: "",
  category: "Digital",
  subcategory: "Device",
  store: "Naver Store",
  url: "",
  images: "",
  status: "want",
});

const createDefaultRecurringDraft = (): RecurringDraft => ({
  name: "",
  amount: "",
  category: "Fixed",
  subcategory: "Subscription",
  billingDay: "1",
  active: true,
  startDate: todayInput(),
  intervalCount: "1",
  intervalUnit: "month",
});

const getDefaultPurchaseDraft = (item: MoneyWishlistItem): PurchaseDraft => ({
  actualPrice: item.purchasedPrice?.toString() ?? item.expectedPrice?.toString() ?? "",
  purchasedDate: item.purchasedAt ?? todayInput(),
  store: item.store ?? "Other",
  category: item.category ?? "Other",
  subcategory: item.subcategory ?? "",
});

const getDaysSince = (date: string) => {
  const added = new Date(`${date}T00:00:00`);
  const today = new Date(`${todayInput()}T00:00:00`);
  return Math.max(
    0,
    Math.floor((today.getTime() - added.getTime()) / (1000 * 60 * 60 * 24))
  );
};

const splitImages = (value: string) => {
  return value
    .split(/[\n,]/)
    .map((item) => item.trim())
    .filter(Boolean);
};

const tagsToDraftValue = (tags?: string[]) =>
  (tags ?? []).map((tag) => `#${tag}`).join(" ");

const createExpenseDraftFromTransaction = (
  transaction: MoneyTransaction
): ExpenseDraft => ({
  name: transaction.name,
  amount: String(transaction.amount),
  date: transaction.date,
  category: transaction.category,
  subcategory: transaction.subcategory ?? "",
  store: transaction.store ?? "Other",
  channel: transaction.channel ?? "offline",
  expenseType: transaction.expenseType,
  hashtags: tagsToDraftValue(transaction.hashtags),
  note: transaction.note ?? "",
});

const getUniqueMoneyOptions = (items: string[]) => {
  const seen = new Set<string>();

  return items.reduce<string[]>((options, item) => {
    const normalized = normalizeMoneyLabel(item);
    const key = normalized.toLowerCase();
    if (!normalized || seen.has(key)) return options;

    seen.add(key);
    options.push(normalized);
    return options;
  }, []);
};

const getPeriodDeltaLabel = (current: number, previous: number) => {
  if (previous <= 0) return "No previous period data";

  const diff = current - previous;
  const sign = diff >= 0 ? "+" : "-";
  const percent = Math.round((Math.abs(diff) / previous) * 100);

  return `${sign}${formatWon(Math.abs(diff))} · ${percent}% vs previous period`;
};

const getTransactionMeta = (transaction: MoneyTransaction) => {
  return [
    transaction.category,
    transaction.subcategory,
    transaction.store,
  ]
    .filter(Boolean)
    .join(" · ");
};

/* Shared controls stay local to MoneyWidget because they are tightly bound to
   the Money category/store catalogs and are not a new design system. */
const CategorySelect = ({
  value,
  onChange,
  className,
}: {
  value: MoneyCategory;
  onChange: (value: MoneyCategory) => void;
  className?: string;
}) => (
  <select
    value={value}
    onChange={(event) => onChange(event.target.value as MoneyCategory)}
    className={className}
  >
    {getActiveMoneyCategories().map((category) => (
      <option key={category.id} value={category.id}>
        {category.label}
      </option>
    ))}
  </select>
);

const StoreInput = ({
  value,
  onChange,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  className?: string;
}) => (
  <>
    <input
      value={value}
      onChange={(event) => onChange(event.target.value)}
      onBlur={(event) => onChange(normalizeMoneyLabel(event.target.value))}
      list="money-store-defaults"
      className={className}
      placeholder="Store"
    />
  </>
);

const SubcategoryInput = ({
  value,
  onChange,
  category,
  options,
  scope,
}: {
  value: string;
  onChange: (value: string) => void;
  category: MoneyCategory;
  options: string[];
  scope: string;
}) => {
  const listId = `money-subcategories-${scope}-${category.toLowerCase()}`;

  return (
    <>
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onBlur={(event) => onChange(normalizeMoneyLabel(event.target.value))}
        list={listId}
        placeholder="Type or choose"
      />

      <datalist id={listId}>
        {options.map((subcategory) => (
          <option key={subcategory} value={subcategory} />
        ))}
      </datalist>
    </>
  );
};

/* SVG donut chart.
   No chart dependency is used; each transaction category becomes one circle
   stroke segment and clicking a segment toggles the category detail filter. */
const SpendingDonut = ({
  items,
  total,
  selectedCategory,
  onSelect,
}: {
  items: ReturnType<typeof getCategoryBreakdown>;
  total: number;
  selectedCategory: MoneyCategory | null;
  onSelect: (category: MoneyCategory | null) => void;
}) => {
  const radius = 43;
  const circumference = 2 * Math.PI * radius;
  const segments = items.map((item, index) => {
    const dash = total > 0 ? (item.amount / total) * circumference : 0;
    const previousDash = items
      .slice(0, index)
      .reduce(
        (sum, previousItem) =>
          sum +
          (total > 0 ? (previousItem.amount / total) * circumference : 0),
        0
      );

    return {
      ...item,
      dash,
      strokeDashoffset: -previousDash,
    };
  });

  return (
    <div className="money-donut">
      <svg viewBox="0 0 120 120" className="money-donut-svg" aria-hidden="true">
        <circle
          cx="60"
          cy="60"
          r={radius}
          className="money-donut-track"
          fill="none"
          strokeWidth="14"
        />

        {segments.map((item) => {
          return (
            <circle
              key={item.key}
              cx="60"
              cy="60"
              r={radius}
              fill="none"
              stroke={item.color}
              strokeWidth={selectedCategory === item.key ? 16 : 14}
              strokeLinecap="round"
              strokeDasharray={`${item.dash} ${circumference}`}
              strokeDashoffset={item.strokeDashoffset}
              className={cn(
                "money-donut-segment",
                selectedCategory === item.key && "is-selected"
              )}
              transform="rotate(-90 60 60)"
              onClick={() =>
                onSelect(selectedCategory === item.key ? null : (item.key as MoneyCategory))
              }
            />
          );
        })}
      </svg>

      <div className="money-donut-center">
        <strong>{formatWon(total)}</strong>
        <span>Total spent</span>
      </div>
    </div>
  );
};

/* [Figma] Overview / Category Legend
   도넛 옆(넓은 화면) 또는 아래(모바일 세로)에 나오는 카테고리 목록.
   각 행을 누르면 그 카테고리만 아래 "Category detail" 목록에 걸러진다(다시 누르면 해제).
   배치 CSS: src/styles/widgets/money.css "4. Overview: 차트" (.money-category-row)
   모바일 CSS: src/styles/responsive/money-mobile-portrait.css */
const CategoryLegend = ({
  items,
  selectedCategory,
  onSelect,
}: {
  items: ReturnType<typeof getCategoryBreakdown>;
  selectedCategory: MoneyCategory | null;
  onSelect: (category: MoneyCategory | null) => void;
}) => (
  <div className="money-category-list">
    {items.length === 0 ? (
      <div className="money-empty">No category spending yet.</div>
    ) : (
      items.map((item) => (
        <button
          key={item.key}
          type="button"
          onClick={() =>
            onSelect(selectedCategory === item.key ? null : (item.key as MoneyCategory))
          }
          className={cn(
            "money-category-row",
            selectedCategory === item.key && "is-selected"
          )}
          style={{ "--money-color": item.color } as CSSProperties}
        >
          {/* [Figma] Category Row 구조:
             [● 색 점] [카테고리 이름 ........ 금액] [%]
                       [━━━━━━━ 비율 막대 ━━━━━━━]
             막대 폭 = 이 카테고리 비율(%). 색 = --money-color (카테고리 색). */}
          <span className="money-color-dot" />
          <span className="money-category-name">{item.label}</span>
          <strong>{formatWon(item.amount)}</strong>
          <em>{item.percentage}%</em>
          <span className="money-category-bar" aria-hidden="true">
            <span style={{ width: `${Math.max(3, item.percentage)}%` }} />
          </span>
        </button>
      ))
    )}
  </div>
);

const moneyStoreBarColors = [
  "#f0a6b7",
  "#f5bd8c",
  "#f3d28d",
  "#b8d99a",
  "#a6d9d0",
  "#9fc4ef",
  "#c3b0e9",
  "#d7b7d9",
];

const getMoneyStoreBarFill = (index: number) => {
  const color = moneyStoreBarColors[index] ?? moneyStoreBarColors.at(-1) ?? "#9fc4ef";

  return `linear-gradient(90deg, color-mix(in srgb, ${color} 78%, #ffffff 22%), color-mix(in srgb, ${color} 48%, #ffffff 52%))`;
};

const StoreBars = ({ items }: { items: ReturnType<typeof getStoreBreakdown> }) => (
  <div className="money-store-bars">
    {items.length === 0 ? (
      <div className="money-empty">No store spending yet.</div>
    ) : (
      items.slice(0, 8).map((item, index) => (
        <div
          key={item.key}
          className="money-store-row"
          style={
            {
              "--money-bar-fill": getMoneyStoreBarFill(index),
            } as CSSProperties
          }
        >
          <span>{item.label}</span>
          <div className="money-store-track">
            <div
              className="money-store-fill"
              style={{ width: `${Math.max(5, item.percentage)}%` }}
            />
          </div>
          <strong>{formatWon(item.amount)}</strong>
        </div>
      ))
    )}
  </div>
);

const TransactionList = ({
  transactions,
  onDelete,
  onEdit,
  onEditRecurring,
}: {
  transactions: MoneyDisplayTransaction[];
  onDelete?: (id: string) => void;
  onEdit?: (transaction: MoneyTransaction) => void;
  /** 반복 지출에서 자동 생성된 행을 눌렀을 때 → Recurring 탭의 해당 항목 편집기를 연다 */
  onEditRecurring?: (recurringId: string) => void;
}) => {
  /* groupTransactionsByDate only needs the MoneyTransaction fields. The
     optional projection metadata is preserved on the original row objects,
     so this cast keeps the display-only recurring marker available here. */
  const groups = groupTransactionsByDate(transactions) as Array<{
    date: string;
    transactions: MoneyDisplayTransaction[];
  }>;

  if (groups.length === 0) {
    return <div className="money-empty">No transactions for this view.</div>;
  }

  return (
    <div className="money-transaction-groups">
      {groups.map((group) => (
        <section key={group.date} className="money-date-group">
          <div className="money-date-heading">
            <CalendarDays className="w-3.5 h-3.5" />
            <span>{group.date}</span>
          </div>

          <div className="money-transaction-list">
            {group.transactions.map((transaction) => {
              const category = getCategoryDefinition(transaction.category);

              return (
                <button
                  key={transaction.id}
                  type="button"
                  className={cn(
                    "money-transaction-row",
                    transaction.isRecurringProjection && "is-recurring-projection"
                  )}
                  onClick={() => {
                    if (transaction.isRecurringProjection) {
                      if (transaction.recurringExpenseId) {
                        onEditRecurring?.(transaction.recurringExpenseId);
                      }
                      return;
                    }
                    onEdit?.(transaction);
                  }}
                >
                  <span
                    className="money-transaction-mark"
                    style={{ backgroundColor: category.color }}
                  />

                  <div className="money-transaction-copy">
                    <strong>{transaction.name}</strong>
                    <span>{getTransactionMeta(transaction)}</span>
                    {transaction.isRecurringProjection && (
                      <em className="money-transaction-tags">
                        recurring fixed cost
                      </em>
                    )}
                    {transaction.hashtags && transaction.hashtags.length > 0 && (
                      <em className="money-transaction-tags">
                        {transaction.hashtags.map((tag) => `#${tag}`).join(" ")}
                      </em>
                    )}
                  </div>

                  <div className="money-transaction-side">
                    <strong>{formatWon(transaction.amount)}</strong>
                    {onDelete && !transaction.isRecurringProjection && (
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          onDelete(transaction.id);
                        }}
                        className="money-icon-button gd-hit-target"
                        title="Delete transaction"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
};

/* 좁은 타일용 짧은 금액 표기. 1만 이상은 "만" 단위 (₩74.7만, ₩100만).
   전체 금액은 title 속성(길게 누르면 보임)으로 따로 준다. */
const formatWonCompact = (value: number) => {
  const abs = Math.abs(value);
  if (abs < 10000) return formatWon(value);
  const man = value / 10000;
  const text = abs >= 1000000 ? Math.round(man).toLocaleString("ko-KR") : man.toFixed(1).replace(/\.0$/, "");
  return `₩${text}만`;
};

/* [Figma] Insight / Sparkline — 지출 추세 타일 안의 꺾은선.
   values = 기간 안의 하루별 지출 합. SVG 하나, 색은 currentColor (테마 파일에서 지정). */
const Sparkline = ({ values }: { values: number[] }) => {
  const max = Math.max(1, ...values);
  const step = values.length > 1 ? 100 / (values.length - 1) : 100;
  const points = values
    .map((value, index) => `${(index * step).toFixed(2)},${(38 - (value / max) * 34).toFixed(2)}`)
    .join(" ");
  return (
    <svg className="money-sparkline" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true">
      <polyline points={points} fill="none" strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
    </svg>
  );
};

/* [Figma] Insight / Proportion Bar — 타일용 "전체 중 비율" 막대 + 상위 3개 목록.
   Handheld chart-type-selection: 6개 미만의 부분/전체는 도넛(각도)보다 막대(길이)가
   한눈에 비교가 빠르다. 그래서 작은 타일에서는 도넛 대신 이 막대를 쓴다.
     ┌██████████████▓▓▓▓▓░░┐   ← 한 줄 누적 막대 (조각 폭 = 비율)
     ● Fixed       70%
     ● Study       16%
     ● Food         9%
   segments = [{label, value, color}] (큰 순으로 정렬해서 넘긴다) */
const ProportionBar = ({
  segments,
}: {
  segments: Array<{ label: string; value: number; color: string }>;
}) => {
  const total = segments.reduce((sum, item) => sum + item.value, 0);
  if (total <= 0) return <span className="money-proportion-empty">No spending yet</span>;
  return (
    <div className="money-proportion">
      <div className="money-proportion-bar" aria-hidden="true">
        {segments.map((item) => (
          <span
            key={item.label}
            style={{ width: `${(item.value / total) * 100}%`, background: item.color }}
          />
        ))}
      </div>
      <ul className="money-proportion-legend">
        {segments.slice(0, 3).map((item) => (
          <li key={item.label}>
            <i style={{ background: item.color }} />
            <span>{item.label}</span>
            <b>{Math.round((item.value / total) * 100)}%</b>
          </li>
        ))}
      </ul>
    </div>
  );
};

/* ============================================================
   [Figma] Overview / Money Flow (Sankey)
   레퍼런스 "돈의 흐름" 차트. 수입 데이터가 아직 없어 예산을 출발점으로 쓴다.
     왼쪽 열   : Budget (예산. 지출이 예산보다 크면 지출 합계)
     가운데 열 : Fixed(고정) / Variable(변동·일회성) / Left(남은 돈)
     오른쪽 열 : 고정·변동 안의 카테고리별 금액 + Left
   띠(link) 굵기 = 금액 비율. SVG 하나로 그리며 차트 라이브러리는 쓰지 않는다.
   CSS: src/styles/widgets/money.css "[Figma] Overview / Money Flow"
        색은 src/styles/themes/widgets/money.css 같은 이름 절
   ============================================================ */
type FlowNode = { key: string; label: string; value: number; color: string };

/* Sankey 색: 고정/변동은 상태가 아니므로 상태 빨강을 쓰지 않는다 (Handheld: status-color-semantics).
   남은 돈은 "좋은 상태"라 safe 초록 토큰과 같은 뜻으로 맞춘다. */
const flowColors = {
  fixed: "#9aa7e6",
  variable: "#c7b5ef",
  left: "var(--money-status-safe)",
};

const MoneyFlowSankey = ({
  budget,
  transactions,
}: {
  budget: number;
  transactions: MoneyTransaction[];
}) => {
  const spent = getTotalAmount(transactions);
  const total = Math.max(budget, spent, 1);
  const W = 340;
  const H = 260;
  const gap = 6;
  const nodeW = 10;
  const colX = [0, 120, 236];

  /* 가운데 열 */
  const isFixed = (t: MoneyTransaction) => t.expenseType === "fixed";
  const fixedTx = transactions.filter(isFixed);
  const variableTx = transactions.filter((t) => !isFixed(t));
  const left = Math.max(0, budget - spent);
  const middle: FlowNode[] = [
    { key: "fixed", label: "Fixed", value: getTotalAmount(fixedTx), color: flowColors.fixed },
    { key: "variable", label: "Variable", value: getTotalAmount(variableTx), color: flowColors.variable },
    { key: "left", label: "Left", value: left, color: flowColors.left },
  ].filter((node) => node.value > 0);

  /* 오른쪽 열: 고정/변동 각각의 카테고리 (큰 순) + Left */
  const byCategory = (list: MoneyTransaction[], parent: string) =>
    getCategoryBreakdown(list).map((item) => ({
      key: `${parent}-${item.key}`,
      parent,
      label: item.label,
      value: item.amount,
      color: item.color ?? "#c3b0e9",
    }));
  const right = [
    ...byCategory(fixedTx, "fixed"),
    ...byCategory(variableTx, "variable"),
    ...(left > 0
      ? [{ key: "left-end", parent: "left", label: "Left", value: left, color: flowColors.left }]
      : []),
  ];

  /* [Figma] Money flow / 높이 = 금액 비율
     - 세 열 모두 같은 배율(scale)을 써야 띠 굵기가 부모·자식 사이에서 맞는다.
       예전엔 오른쪽 열에 최소 11px 를 강제로 줘서 작은 카테고리가 실제보다 커 보이고,
       열 전체가 그림 높이(H)를 넘어 아래가 잘렸다.
     - 배율은 노드가 가장 많은 열(보통 오른쪽)의 간격을 빼고 계산 → 어떤 열도 H 를 넘지 않는다.
     - 작은 금액은 막대는 실제 비율(최소 2px)대로, 이름표만 겹치지 않게 아래로 밀어 둔다. */
  const scale = (H - gap * Math.max(0, Math.max(middle.length, right.length) - 1)) / total;
  const layout = <T extends { value: number }>(nodes: T[]) => {
    let y = 0;
    return nodes.map((node) => {
      const h = Math.max(2, node.value * scale);
      const placed = { ...node, y, h };
      y += h + gap;
      return placed;
    });
  };
  const midPlaced = layout(middle);
  const rightPlaced = layout(right);
  /* 오른쪽 이름표 y: 막대 가운데, 단 앞 이름표와 최소 12px 떨어지게 */
  const rightLabelY: number[] = [];
  rightPlaced.forEach((node, index) => {
    const center = node.y + node.h / 2 + 3;
    rightLabelY.push(index === 0 ? Math.max(9, center) : Math.max(center, rightLabelY[index - 1] + 12));
  });
  const sourceH = Math.max(spent, budget) * scale;

  /* 두 노드 사이 띠: 위/아래 가장자리를 베지어 곡선으로 잇는다 */
  const band = (x0: number, y0: number, x1: number, y1: number, h: number) => {
    const mx = (x0 + x1) / 2;
    return `M${x0},${y0} C${mx},${y0} ${mx},${y1} ${x1},${y1} L${x1},${y1 + h} C${mx},${y1 + h} ${mx},${y0 + h} ${x0},${y0 + h} Z`;
  };

  /* 띠 경로를 렌더 전에 미리 계산 (JSX 안에서 커서 변수를 바꾸지 않도록) */
  const leftLinks = midPlaced.map((node, index) => {
    const sourceY = midPlaced.slice(0, index).reduce((sum, prev) => sum + prev.h, 0);
    return { key: node.key, d: band(colX[0] + nodeW, sourceY, colX[1], node.y, node.h), color: node.color };
  });
  const midCursor: Record<string, number> = {};
  const rightLinks = rightPlaced.flatMap((node) => {
    const parent = midPlaced.find((m) => m.key === node.parent);
    if (!parent) return [];
    const offset = midCursor[parent.key] ?? 0;
    midCursor[parent.key] = offset + node.h;
    return [{ key: node.key, d: band(colX[1] + nodeW, parent.y + offset, colX[2], node.y, node.h), color: node.color }];
  });

  if (spent <= 0 && budget <= 0) {
    return <div className="money-empty">No budget or spending yet.</div>;
  }

  return (
    <svg className="money-sankey" viewBox={`-2 -4 ${W + 4} ${Math.max(H, (rightLabelY[rightLabelY.length - 1] ?? 0) + 4) + 8}`} role="img" aria-label="Money flow">
      {/* 띠: Budget → 가운데 */}
      {leftLinks.map((link) => (
        <path key={`l-${link.key}`} d={link.d} fill={link.color} className="money-sankey-link" />
      ))}
      {/* 띠: 가운데 → 오른쪽 */}
      {rightLinks.map((link) => (
        <path key={`r-${link.key}`} d={link.d} fill={link.color} className="money-sankey-link" />
      ))}

      {/* 노드 막대 + 라벨 */}
      <rect x={colX[0]} y={0} width={nodeW} height={sourceH} rx={3} className="money-sankey-source" />
      <text x={colX[0] + nodeW + 4} y={10} className="money-sankey-label">
        {spent > budget ? "Spent" : "Budget"}
      </text>
      <text x={colX[0] + nodeW + 4} y={21} className="money-sankey-value">
        {formatWonCompact(Math.max(spent, budget))}
      </text>

      {midPlaced.map((node) => (
        <g key={`n-${node.key}`}>
          <rect x={colX[1]} y={node.y} width={nodeW} height={node.h} rx={3} fill={node.color} />
          <text x={colX[1] - 4} y={node.y + node.h / 2 + 3} textAnchor="end" className="money-sankey-label">
            {node.label} {Math.round((node.value / total) * 100)}%
          </text>
        </g>
      ))}

      {rightPlaced.map((node) => (
        <g key={`n-${node.key}`}>
          <rect x={colX[2]} y={node.y} width={nodeW} height={node.h} rx={3} fill={node.color} />
          {(
            <text x={colX[2] + nodeW + 4} y={rightLabelY[rightPlaced.indexOf(node)]} className="money-sankey-label">
              {node.label}{" "}
              <tspan className="money-sankey-value">{formatWonCompact(node.value)}</tspan>
            </text>
          )}
        </g>
      ))}
    </svg>
  );
};

const Stars = ({ value }: { value: number }) => (
  <span className="money-stars" aria-label={`Need ${value} of 5`}>
    {"★".repeat(value)}
    {"☆".repeat(Math.max(0, 5 - value))}
  </span>
);

/**
 * MoneyWidget
 * 하나의 MoneyData Source of Truth를 inline widget detail이 직접 사용한다.
 * section/filter/selected item/form draft는 일시적인 UI state이고 MoneyData만 저장된다.
 */
export const MoneyWidget = () => {
  const [section, setSection] = useState<MoneySection>("overview");
  const [isFullView, setIsFullView] = useState(false);
  const [spendingView, setSpendingView] = useState<MoneySpendingView>("All");
  const [wishlistView, setWishlistView] = useState<MoneyWishlistView>("All");
  // Expense creation is opt-in inside the widget to keep the ledger compact.
  // 지출 입력폼이 항상 펼쳐져 공간을 차지하지 않도록 토글 상태로 관리한다.
  const [expenseFormOpen, setExpenseFormOpen] = useState(false);
  const [wishlistFormOpen, setWishlistFormOpen] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<MoneyCategory | null>(
    null
  );
  const [selectedExpenseTag, setSelectedExpenseTag] = useState<string | null>(
    null
  );
  const defaultCustomRange = getMonthRangeFromDate(parseInputDate(todayInput()));
  /* Summary 카드의 Budget 타일을 눌렀을 때 입력칸으로 바뀌는지 여부 (UI 전용) */
  const [isBudgetEditing, setIsBudgetEditing] = useState(false);
  /* Budget 탭: 예산 금액을 펼쳐서 편집 중인 카테고리 id */
  const [editingCategoryBudgetId, setEditingCategoryBudgetId] = useState<string | null>(null);
  /* Budget 탭 > Manage categories 의 "새 카테고리" 입력값 */
  const [newCategoryLabel, setNewCategoryLabel] = useState("");
  /* 빠른 기록 칩: 편집(× 표시) 모드 / 원탭 기록 직후 잠깐 뜨는 안내 문구 */
  const [isTemplateEditing, setIsTemplateEditing] = useState(false);
  const [quickAddedLabel, setQuickAddedLabel] = useState<string | null>(null);
  /* 칩으로 폼을 채운 뒤 금액 칸에 바로 커서를 두기 위한 ref */
  const expenseAmountRef = useRef<HTMLInputElement>(null);
  /* Recurring 탭에서 지금 펼쳐서 편집 중인 반복 지출 id (없으면 null) */
  const [editingRecurringId, setEditingRecurringId] = useState<string | null>(null);
  const [periodPreset, setPeriodPreset] = useState<MoneyPeriodPreset>("month");
  const [customStart, setCustomStart] = useState(defaultCustomRange.start);
  const [customEnd, setCustomEnd] = useState(defaultCustomRange.end);
  const [selectedWishlistId, setSelectedWishlistId] = useState<string | null>(
    null
  );
  const [purchaseItemId, setPurchaseItemId] = useState<string | null>(null);
  const [editingTransactionId, setEditingTransactionId] = useState<string | null>(
    null
  );
  const [expenseDraft, setExpenseDraft] = useState(createDefaultExpenseDraft);
  const [editingExpenseDraft, setEditingExpenseDraft] =
    useState<ExpenseDraft | null>(null);
  const [wishlistDraft, setWishlistDraft] = useState(createDefaultWishlistDraft);
  const [recurringDraft, setRecurringDraft] = useState(createDefaultRecurringDraft);
  const [purchaseDraft, setPurchaseDraft] = useState<PurchaseDraft | null>(null);
  /* Expense submit guard:
     Floating windows can receive fast Enter/click repeats before React paints the
     reset form. Keep the guard local to Money so legitimate repeated purchases
     can still be added after a short pause. / 같은 입력이 즉시 여러 번 저장되는
     것을 막되, 나중에 같은 금액을 다시 쓰는 건 허용한다. */
  const lastExpenseSubmitRef = useRef<{
    signature: string;
    submittedAt: number;
  } | null>(null);

  useEffect(() => {
    if (!isFullView) return;
    const previousOverflow = document.documentElement.style.overflow;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsFullView(false);
    };
    document.documentElement.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.documentElement.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isFullView]);

  const { value: storedMoney, setValue: setStoredMoney } =
    useLocalStorage<MoneyStorageShape>("glassday.money", defaultMoneyData);

  // Normalize on read so old glassday.money data can coexist with the new model.
  const money = useMemo(() => normalizeMoneyData(storedMoney), [storedMoney]);
  /* 사용자 카테고리 목록을 moneyUtils 의 공용 함수들(getCategoryDefinition 등)에 알려준다.
     렌더 중 동기 대입이라 이 아래 모든 계산이 최신 목록을 본다. */
  setActiveMoneyCategories(money.categories);

  // Every write goes through this helper so the persisted shape stays canonical.
  const setMoneyData = (updater: (data: MoneyData) => MoneyData) => {
    setStoredMoney((prev) => touchMoneyData(updater(normalizeMoneyData(prev))));
  };

  const selectedRange = useMemo(
    () => getMoneyPeriodRange(periodPreset, customStart, customEnd),
    [customEnd, customStart, periodPreset]
  );
  const previousRange = useMemo(
    () => getPreviousMoneyRange(selectedRange),
    [selectedRange]
  );
  const periodTransactions = useMemo(
    () =>
      getMoneyTransactionsForRange(
        money.transactions,
        money.recurring,
        selectedRange
      ),
    [money.recurring, money.transactions, selectedRange]
  );
  const previousPeriodTransactions = useMemo(
    () =>
      getMoneyTransactionsForRange(
        money.transactions,
        money.recurring,
        previousRange
      ),
    [money.recurring, money.transactions, previousRange]
  );

  const totalSpent = getTotalAmount(periodTransactions);
  /* ── Insight 타일용 파생 값 (Overview 2열 그리드) ── */
  const fixedSpent = getTotalAmount(
    periodTransactions.filter((transaction) => transaction.expenseType === "fixed")
  );
  const variableSpent = totalSpent - fixedSpent;
  const onlineSpent = getTotalAmount(
    periodTransactions.filter((transaction) => transaction.channel === "online")
  );
  /* 기간 안 하루별 지출 합 (Sparkline 데이터) */
  const dailySpending = (() => {
    const days: number[] = [];
    const end = parseInputDate(selectedRange.end);
    for (let cursor = parseInputDate(selectedRange.start); cursor <= end && days.length < 366; cursor = addDays(cursor, 1)) {
      const date = formatInputDate(cursor);
      days.push(getTotalAmount(periodTransactions.filter((item) => item.date === date)));
    }
    return days;
  })();
  /* 하루 예산 = 남은 예산 ÷ 이번 달 남은 날 수(오늘 포함) */
  const daysLeftInMonth = (() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() - now.getDate() + 1;
  })();
  const previousSpent = getTotalAmount(previousPeriodTransactions);
  /* Overview recurring bridge:
     `periodTransactions` already includes virtual recurring rows. Keep a
     derived count/total beside the main total so the floating overview makes
     that projection visible instead of feeling like only manual expenses count.
     반복 지출은 저장된 거래가 아니라 조회 기간에 투영된 행이므로, 합계에
     포함되었는지 사용자가 바로 확인할 수 있게 별도 보조 문구를 만든다. */
  const recurringProjectionTransactions = periodTransactions.filter(
    (transaction) => transaction.isRecurringProjection
  );
  const recurringProjectionTotal = getTotalAmount(recurringProjectionTransactions);
  const budgetPercent = getBudgetPercentage(totalSpent, money.monthlyBudget);
  /* 100%에서 자르지 않은 실제 사용률 (Insight "Budget use" 타일에서 135% 처럼 보여줌) */
  const budgetPercentRaw =
    money.monthlyBudget > 0 ? Math.round((totalSpent / money.monthlyBudget) * 100) : 0;
  const dailyBudget = Math.max(0, money.monthlyBudget - totalSpent) / Math.max(1, daysLeftInMonth);
  const categoryBreakdown = getCategoryBreakdown(periodTransactions);
  const storeBreakdown = getStoreBreakdown(periodTransactions);
  const selectedCategoryTransactions = selectedCategory
    ? periodTransactions.filter((transaction) => transaction.category === selectedCategory)
    : periodTransactions;
  const filteredSpending = filterTransactionsByView(periodTransactions, spendingView);
  /* [Figma] Spending / 해시태그 필터 칩
     태그가 계속 늘어나 칩이 여러 줄을 차지했다 → 이번 기간에 많이 쓴 순으로 정렬하고
     처음엔 자주 쓰는 TAG_PREVIEW_COUNT 개만 보여 준다. 나머지는 "+N" 칩으로 펼치고 "Less" 로 접는다.
     (선택한 태그가 접힌 쪽에 있어도 항상 보이게 앞줄에 붙인다) */
  const expenseTagOptions = useMemo(() => {
    const unique = getUniqueMoneyOptions(
      periodTransactions.flatMap((transaction) => transaction.hashtags ?? [])
    );
    const count = new Map<string, number>();
    periodTransactions.forEach((transaction) =>
      (transaction.hashtags ?? []).forEach((tag) => {
        const key = tag.toLowerCase();
        count.set(key, (count.get(key) ?? 0) + 1);
      })
    );
    return [...unique].sort(
      (a, b) => (count.get(b.toLowerCase()) ?? 0) - (count.get(a.toLowerCase()) ?? 0)
    );
  }, [periodTransactions]);
  const TAG_PREVIEW_COUNT = 6;
  const [showAllExpenseTags, setShowAllExpenseTags] = useState(false);
  const previewExpenseTags = expenseTagOptions.slice(0, TAG_PREVIEW_COUNT);
  const shownExpenseTags = showAllExpenseTags
    ? expenseTagOptions
    : selectedExpenseTag && !previewExpenseTags.includes(selectedExpenseTag)
      ? [...previewExpenseTags, selectedExpenseTag]
      : previewExpenseTags;
  const hiddenExpenseTagCount = expenseTagOptions.length - shownExpenseTags.length;
  const visibleSpending = selectedExpenseTag
    ? filteredSpending.filter((transaction) =>
        (transaction.hashtags ?? []).some(
          (tag) => tag.toLowerCase() === selectedExpenseTag.toLowerCase()
        )
      )
    : filteredSpending;
  const subcategoryOptionsByCategory = useMemo(() => {
    return getActiveMoneyCategories().reduce<Record<MoneyCategory, string[]>>(
      (options, category) => {
        options[category.id] = getUniqueMoneyOptions([
          ...getSubcategories(category.id),
          ...money.transactions
            .filter((transaction) => transaction.category === category.id)
            .map((transaction) => transaction.subcategory ?? ""),
          ...money.wishlist
            .filter((item) => item.category === category.id)
            .map((item) => item.subcategory ?? ""),
          ...money.recurring
            .filter((item) => item.category === category.id)
            .map((item) => item.subcategory ?? ""),
        ]);

        return options;
      },
      {} as Record<MoneyCategory, string[]>
    );
  }, [money.categories, money.recurring, money.transactions, money.wishlist]);
  const filteredWishlist = filterWishlistByView(money.wishlist, wishlistView);
  const selectedWishlist =
    money.wishlist.find((item) => item.id === selectedWishlistId) ?? null;
  const purchaseItem =
    money.wishlist.find((item) => item.id === purchaseItemId) ?? null;
  const editingTransaction =
    money.transactions.find((item) => item.id === editingTransactionId) ?? null;

  const updateExpenseDraft = <K extends keyof ExpenseDraft>(
    key: K,
    value: ExpenseDraft[K]
  ) => {
    setExpenseDraft((prev) => {
      if (key === "category") {
        const category = value as MoneyCategory;
        return {
          ...prev,
          category,
          subcategory: (subcategoryOptionsByCategory[category] ?? [])[0] ?? "",
        };
      }

      return {
        ...prev,
        [key]: value,
      };
    });
  };

  const updateEditingExpenseDraft = <K extends keyof ExpenseDraft>(
    key: K,
    value: ExpenseDraft[K]
  ) => {
    setEditingExpenseDraft((prev) => {
      if (!prev) return prev;

      if (key === "category") {
        const category = value as MoneyCategory;
        return {
          ...prev,
          category,
          subcategory: (subcategoryOptionsByCategory[category] ?? [])[0] ?? "",
        };
      }

      return {
        ...prev,
        [key]: value,
      };
    });
  };

  const updateWishlistDraft = <K extends keyof WishlistDraft>(
    key: K,
    value: WishlistDraft[K]
  ) => {
    setWishlistDraft((prev) => {
      if (key === "category") {
        const category = value as MoneyCategory;
        return {
          ...prev,
          category,
          subcategory: (subcategoryOptionsByCategory[category] ?? [])[0] ?? "",
        };
      }

      return {
        ...prev,
        [key]: value,
      };
    });
  };

  const updateRecurringDraft = <K extends keyof RecurringDraft>(
    key: K,
    value: RecurringDraft[K]
  ) => {
    setRecurringDraft((prev) => {
      if (key === "category") {
        const category = value as MoneyCategory;
        return {
          ...prev,
          category,
          subcategory: getSubcategories(category)[0] ?? "",
        };
      }

      return {
        ...prev,
        [key]: value,
      };
    });
  };

  const addExpense = (event?: FormEvent) => {
    event?.preventDefault();

    const amount = parseMoneyAmount(expenseDraft.amount);
    if (!expenseDraft.name.trim() || amount <= 0 || !expenseDraft.date) return;

    const submittedAt = Date.now();
    const subcategory = normalizeMoneyLabel(expenseDraft.subcategory);
    const store = normalizeMoneyLabel(expenseDraft.store) || "Other";
    const hashtags = normalizeMoneyHashtags(expenseDraft.hashtags);
    const expenseSignature = [
      expenseDraft.name.trim(),
      amount,
      expenseDraft.date,
      expenseDraft.category,
      subcategory,
      store,
      expenseDraft.channel,
      expenseDraft.expenseType,
      hashtags.join(","),
      expenseDraft.note.trim(),
    ].join("\u001f");
    const lastSubmit = lastExpenseSubmitRef.current;

    if (
      lastSubmit?.signature === expenseSignature &&
      submittedAt - lastSubmit.submittedAt < 1200
    ) {
      return;
    }

    lastExpenseSubmitRef.current = {
      signature: expenseSignature,
      submittedAt,
    };

    const now = new Date(submittedAt).toISOString();
    const transaction: MoneyTransaction = {
      id: createId("money-transaction"),
      name: expenseDraft.name.trim(),
      amount,
      date: expenseDraft.date,
      category: expenseDraft.category,
      subcategory: subcategory || undefined,
      store,
      channel: expenseDraft.channel,
      expenseType: expenseDraft.expenseType,
      hashtags,
      note: expenseDraft.note.trim() || undefined,
      createdAt: now,
      updatedAt: now,
    };

    setMoneyData((prev) => {
      /* Storage-level duplicate guard:
         If a submit event is replayed while localStorage/cloud listeners are
         refreshing state, keep only one recent identical transaction. */
      const recentDuplicate = prev.transactions.some((item) => {
        const createdAt = Date.parse(item.createdAt);
        return (
          item.name === transaction.name &&
          item.amount === transaction.amount &&
          item.date === transaction.date &&
          item.category === transaction.category &&
          (item.subcategory ?? "") === (transaction.subcategory ?? "") &&
          (item.store ?? "Other") === (transaction.store ?? "Other") &&
          (item.channel ?? "offline") === (transaction.channel ?? "offline") &&
          item.expenseType === transaction.expenseType &&
          (item.hashtags ?? []).join(",") ===
            (transaction.hashtags ?? []).join(",") &&
          (item.note ?? "") === (transaction.note ?? "") &&
          Number.isFinite(createdAt) &&
          Math.abs(submittedAt - createdAt) < 2000
        );
      });

      if (recentDuplicate) return prev;

      return {
        ...prev,
        transactions: [transaction, ...prev.transactions],
      };
    });
    setExpenseDraft(createDefaultExpenseDraft());
    setExpenseFormOpen(false);
  };

  /* ── 빠른 기록 (Spending > Add Expense 카드의 칩) ─────────────────
     칩 = money.templates 하나.
     - 금액이 저장된 칩: 누르면 오늘 날짜로 바로 기록 (원탭 기록)
     - 금액이 없는 칩: 입력 폼을 채우고 금액 칸으로 포커스
     "Save as template" 로 지금 폼 값을 새 칩으로 저장, "Edit" 모드에서 × 로 삭제 */
  const applyQuickTemplate = (template: MoneyQuickTemplate) => {
    if (template.amount && template.amount > 0) {
      const now = new Date().toISOString();
      const transaction: MoneyTransaction = {
        id: createId("money-transaction"),
        name: template.name,
        amount: template.amount,
        date: todayInput(),
        category: template.category,
        subcategory: template.subcategory || undefined,
        store: template.store || "Other",
        channel: template.store === "Offline" ? "offline" : "online",
        expenseType: template.expenseType,
        hashtags: [],
        createdAt: now,
        updatedAt: now,
      };
      setMoneyData((prev) => ({ ...prev, transactions: [transaction, ...prev.transactions] }));
      setQuickAddedLabel(`${template.label} ${formatWon(template.amount)} added`);
      window.setTimeout(() => setQuickAddedLabel(null), 2200);
      return;
    }

    setExpenseDraft((prev) => ({
      ...prev,
      name: template.name,
      category: template.category,
      subcategory: template.subcategory,
      store: template.store,
      channel: template.store === "Offline" ? "offline" : "online",
      expenseType: template.expenseType,
      amount: "",
      hashtags: "",
      date: todayInput(),
    }));
    setExpenseFormOpen(true);
    setSection("spending");
    window.setTimeout(() => expenseAmountRef.current?.focus(), 0);
  };

  const saveDraftAsTemplate = () => {
    const name = expenseDraft.name.trim();
    if (!name) return;
    const amount = parseMoneyAmount(expenseDraft.amount);
    setMoneyData((prev) => ({
      ...prev,
      templates: [
        ...prev.templates.filter((item) => item.name !== name),
        {
          id: createId("money-template"),
          label: name,
          name,
          category: expenseDraft.category,
          subcategory: normalizeMoneyLabel(expenseDraft.subcategory),
          store: normalizeMoneyLabel(expenseDraft.store),
          expenseType: expenseDraft.expenseType,
          amount: amount > 0 ? amount : undefined,
        },
      ],
    }));
  };

  const removeTemplate = (id: string) => {
    setMoneyData((prev) => ({
      ...prev,
      templates: prev.templates.filter((item) => item.id !== id),
    }));
  };

  const removeTransaction = (id: string) => {
    setMoneyData((prev) => ({
      ...prev,
      transactions: prev.transactions.filter((transaction) => transaction.id !== id),
    }));
    if (editingTransactionId === id) {
      setEditingTransactionId(null);
      setEditingExpenseDraft(null);
    }
  };

  const openTransactionEditor = (transaction: MoneyTransaction) => {
    setEditingTransactionId(transaction.id);
    setEditingExpenseDraft(createExpenseDraftFromTransaction(transaction));
    setSection("spending");
  };

  const closeTransactionEditor = () => {
    setEditingTransactionId(null);
    setEditingExpenseDraft(null);
  };

  const saveEditedTransaction = (event: FormEvent) => {
    event.preventDefault();
    if (!editingTransactionId || !editingExpenseDraft) return;

    const amount = parseMoneyAmount(editingExpenseDraft.amount);
    if (!editingExpenseDraft.name.trim() || amount <= 0 || !editingExpenseDraft.date) {
      return;
    }

    const subcategory = normalizeMoneyLabel(editingExpenseDraft.subcategory);
    const store = normalizeMoneyLabel(editingExpenseDraft.store) || "Other";
    const hashtags = normalizeMoneyHashtags(editingExpenseDraft.hashtags);

    setMoneyData((prev) => ({
      ...prev,
      transactions: prev.transactions.map((transaction) =>
        transaction.id === editingTransactionId
          ? {
              ...transaction,
              name: editingExpenseDraft.name.trim(),
              amount,
              date: editingExpenseDraft.date,
              category: editingExpenseDraft.category,
              subcategory: subcategory || undefined,
              store,
              channel: editingExpenseDraft.channel,
              expenseType: editingExpenseDraft.expenseType,
              hashtags,
              note: editingExpenseDraft.note.trim() || undefined,
              updatedAt: new Date().toISOString(),
            }
          : transaction
      ),
    }));

    closeTransactionEditor();
  };

  const addWishlistItem = (event: FormEvent) => {
    event.preventDefault();
    if (!wishlistDraft.name.trim()) return;

    const item: MoneyWishlistItem = {
      id: createId("money-wishlist"),
      name: wishlistDraft.name.trim(),
      reason: wishlistDraft.reason.trim(),
      need: Math.min(5, Math.max(1, Number(wishlistDraft.need) || 3)),
      expectedPrice: wishlistDraft.expectedPrice
        ? parseMoneyAmount(wishlistDraft.expectedPrice)
        : undefined,
      category: wishlistDraft.category,
      subcategory: normalizeMoneyLabel(wishlistDraft.subcategory) || undefined,
      store: normalizeMoneyLabel(wishlistDraft.store) || undefined,
      url: wishlistDraft.url.trim() || undefined,
      images: splitImages(wishlistDraft.images),
      status: wishlistDraft.status,
      addedAt: todayInput(),
    };

    setMoneyData((prev) => ({
      ...prev,
      wishlist: [item, ...prev.wishlist],
    }));
    setSelectedWishlistId(item.id);
    setWishlistDraft(createDefaultWishlistDraft());
    setWishlistFormOpen(false);
  };

  const updateWishlistItem = (
    id: string,
    patch: Partial<MoneyWishlistItem>
  ) => {
    setMoneyData((prev) => ({
      ...prev,
      wishlist: prev.wishlist.map((item) =>
        item.id === id
          ? {
              ...item,
              ...patch,
            }
          : item
      ),
    }));
  };

  const removeWishlistItem = (id: string) => {
    setMoneyData((prev) => ({
      ...prev,
      wishlist: prev.wishlist.filter((item) => item.id !== id),
    }));
    setSelectedWishlistId((prev) => (prev === id ? null : prev));
  };

  const openPurchaseDialog = (item: MoneyWishlistItem) => {
    setPurchaseItemId(item.id);
    setPurchaseDraft(getDefaultPurchaseDraft(item));
  };

  const confirmPurchase = (event: FormEvent) => {
    event.preventDefault();
    if (!purchaseItem || !purchaseDraft) return;

    const amount = parseMoneyAmount(purchaseDraft.actualPrice);
    if (amount <= 0 || !purchaseDraft.purchasedDate) return;

    setMoneyData((prev) => {
      const item = prev.wishlist.find((candidate) => candidate.id === purchaseItem.id);
      if (!item) return prev;

      const existingTransactionId = item.transactionId;
      const existingTransaction = existingTransactionId
        ? prev.transactions.some((transaction) => transaction.id === existingTransactionId)
        : false;

      if (existingTransactionId && existingTransaction) {
        return {
          ...prev,
          wishlist: prev.wishlist.map((candidate) =>
            candidate.id === item.id
              ? {
                  ...candidate,
                  status: "purchased",
                  purchasedAt: purchaseDraft.purchasedDate,
                  purchasedPrice: amount,
                  store: normalizeMoneyLabel(purchaseDraft.store),
                  category: purchaseDraft.category,
                  subcategory:
                    normalizeMoneyLabel(purchaseDraft.subcategory) || undefined,
                }
              : candidate
          ),
        };
      }

      const transaction = createTransactionFromWishlist(item, {
        amount,
        date: purchaseDraft.purchasedDate,
        store:
          normalizeMoneyLabel(purchaseDraft.store) ||
          normalizeMoneyLabel(item.store ?? "") ||
          "Other",
        category: purchaseDraft.category,
        subcategory: normalizeMoneyLabel(purchaseDraft.subcategory) || undefined,
      });

      return {
        ...prev,
        transactions: [transaction, ...prev.transactions],
        wishlist: prev.wishlist.map((candidate) =>
          candidate.id === item.id
            ? {
                ...candidate,
                status: "purchased",
                purchasedAt: purchaseDraft.purchasedDate,
                purchasedPrice: amount,
                store: normalizeMoneyLabel(purchaseDraft.store),
                category: purchaseDraft.category,
                subcategory:
                  normalizeMoneyLabel(purchaseDraft.subcategory) || undefined,
                transactionId: transaction.id,
              }
            : candidate
        ),
      };
    });

    setPurchaseItemId(null);
    setPurchaseDraft(null);
    setSection("overview");
  };

  const addRecurring = (event: FormEvent) => {
    event.preventDefault();

    const amount = parseMoneyAmount(recurringDraft.amount);
    if (!recurringDraft.name.trim() || amount <= 0) return;

    const recurring: MoneyRecurringExpense = {
      id: createId("money-recurring"),
      name: recurringDraft.name.trim(),
      amount,
      category: recurringDraft.category,
      subcategory: normalizeMoneyLabel(recurringDraft.subcategory) || undefined,
      /* 월/년 주기의 결제일 = 첫 결제일의 "일" */
      billingDay: recurringDraft.startDate
        ? parseInputDate(recurringDraft.startDate).getDate()
        : Math.min(31, Math.max(1, Number(recurringDraft.billingDay) || 1)),
      active: recurringDraft.active,
      startDate: recurringDraft.startDate || undefined,
      intervalCount: Math.max(1, Number(recurringDraft.intervalCount) || 1),
      intervalUnit: recurringDraft.intervalUnit,
    };

    setMoneyData((prev) => ({
      ...prev,
      recurring: [recurring, ...prev.recurring],
    }));
    setRecurringDraft(createDefaultRecurringDraft());
  };

  const updateRecurring = (
    id: string,
    patch: Partial<MoneyRecurringExpense>
  ) => {
    setMoneyData((prev) => ({
      ...prev,
      recurring: prev.recurring.map((item) =>
        item.id === id
          ? {
              ...item,
              ...patch,
            }
          : item
      ),
    }));
  };

  /* 반복 지출 행(또는 거래 목록의 반복 지출 행)을 눌렀을 때: Recurring 탭으로 가서 그 행을 펼친다 */
  const openRecurringEditor = (id: string) => {
    setSection("recurring");
    setEditingRecurringId((current) => (current === id ? null : id));
  };

  /* ── 카테고리 관리 (Budget 탭) ───────────────────────────── */
  const updateCategory = (id: string, patch: Partial<MoneyCategoryDefinition>) => {
    setMoneyData((prev) => ({
      ...prev,
      categories: prev.categories.map((category) =>
        category.id === id ? { ...category, ...patch } : category
      ),
    }));
  };

  const addCategory = (event: FormEvent) => {
    event.preventDefault();
    const label = newCategoryLabel.trim();
    if (!label) return;
    setMoneyData((prev) => {
      if (prev.categories.some((category) => category.label.toLowerCase() === label.toLowerCase())) {
        return prev;
      }
      const used = new Set(prev.categories.map((category) => category.color));
      const color =
        moneyCategoryColorPalette.find((candidate) => !used.has(candidate)) ??
        moneyCategoryColorPalette[prev.categories.length % moneyCategoryColorPalette.length];
      const next: MoneyCategoryDefinition = {
        id: createId("money-category"),
        label,
        color,
        subcategories: [],
        budget: 0,
      };
      /* "Other" 는 항상 맨 끝에 두고 그 앞에 새 카테고리를 넣는다 */
      const others = prev.categories.filter((category) => category.id === "Other");
      return {
        ...prev,
        categories: [...prev.categories.filter((category) => category.id !== "Other"), next, ...others],
      };
    });
    setNewCategoryLabel("");
  };

  /* 카테고리 삭제: 그 카테고리를 쓰던 지출·위시리스트·반복지출·템플릿은 "Other" 로 옮긴다 */
  const removeCategory = (id: string) => {
    if (id === "Other") return;
    const label = getCategoryDefinition(id).label;
    if (!window.confirm(`Delete "${label}"? Its records move to Other.`)) return;
    setMoneyData((prev) => ({
      ...prev,
      categories: prev.categories.filter((category) => category.id !== id),
      transactions: prev.transactions.map((item) =>
        item.category === id ? { ...item, category: "Other", subcategory: undefined } : item
      ),
      wishlist: prev.wishlist.map((item) =>
        item.category === id ? { ...item, category: "Other", subcategory: undefined } : item
      ),
      recurring: prev.recurring.map((item) =>
        item.category === id ? { ...item, category: "Other", subcategory: undefined } : item
      ),
      templates: prev.templates.map((item) =>
        item.category === id ? { ...item, category: "Other", subcategory: "" } : item
      ),
    }));
  };

  const removeRecurring = (id: string) => {
    setMoneyData((prev) => ({
      ...prev,
      recurring: prev.recurring.filter((item) => item.id !== id),
    }));
  };

  const moneyCard = (
      <GlassCard
        title="Money"
        subtitle={`${selectedRange.label} · ${formatWon(totalSpent)} spent`}
        icon={<Wallet className="w-4 h-4" />}
        className={cn("money-widget", isFullView && "is-full-view")}
        actions={
          <div className="widget-frame__action-group">
            <button
              type="button"
              onClick={() => {
                setSection("spending");
                setExpenseFormOpen(true);
              }}
              className="glass-button money-action-button"
              title="Add expense"
              aria-label="Add expense"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setIsFullView((current) => !current)}
              className="money-icon-button gd-hit-target"
              title={isFullView ? "Exit full view" : "Open full view"}
              aria-label={isFullView ? "Exit Money full view" : "Open Money full view"}
            >
              {isFullView ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
            </button>
          </div>
        }
      >
        <datalist id="money-store-defaults">
          {moneyStoreDefaults.map((store) => (
            <option key={store} value={store} />
          ))}
        </datalist>

        {/* Scroll Container: section navigation과 선택된 finance section content */}
        <div className="money-detail">
          {/* Figma Component Set: Section Tab / Default · Selected */}
          <nav className="money-section-tabs" aria-label="Money sections">
            {(["overview", "spending", "budget", "wishlist", "recurring"] as MoneySection[]).map(
              (item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setSection(item)}
                  aria-label={`${item[0].toUpperCase() + item.slice(1)} section`}
                  title={item[0].toUpperCase() + item.slice(1)}
                  className={cn("money-section-tab gd-hit-target", section === item && "is-active")}
                >
                  {item === "overview" && <ReceiptText className="w-3.5 h-3.5" />}
                  {item === "spending" && <ShoppingBag className="w-3.5 h-3.5" />}
                  {item === "wishlist" && <Heart className="w-3.5 h-3.5" />}
                  {item === "budget" && <PiggyBank className="w-3.5 h-3.5" />}
                  {item === "recurring" && <Repeat className="w-3.5 h-3.5" />}
                  <span>{item[0].toUpperCase() + item.slice(1)}</span>
                </button>
              )
            )}
          </nav>

          {/* Range Filter:
             Overview, charts, store bars, and Spending list all read this
             range. 기본값은 현재 월이며 사용자가 주/2주/오늘/직접 기간으로
             빠르게 전환할 수 있다. */}
          <section className="money-period-control" aria-label="Money period filter">
            <div className="money-period-buttons">
              {moneyPeriodOptions.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setPeriodPreset(option.id)}
                  className={cn(
                    "money-pill gd-hit-target",
                    periodPreset === option.id && "is-active"
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>

            {periodPreset === "custom" && (
              <div className="money-period-custom">
                <label>
                  <span>Start</span>
                  <input
                    type="date"
                    value={customStart}
                    onChange={(event) => setCustomStart(event.target.value)}
                  />
                </label>
                <label>
                  <span>End</span>
                  <input
                    type="date"
                    value={customEnd}
                    onChange={(event) => setCustomEnd(event.target.value)}
                  />
                </label>
              </div>
            )}
          </section>

          {section === "overview" && (
            <div className="money-overview-grid">
              {/* ── [Figma] Overview / Summary Card ───────────────────────
                 화면: Overview 탭 맨 위 큰 카드 (모바일 레퍼런스의 "이번 달 지출" 카드)
                 구조 (위→아래):
                   .money-summary-period   기간 칩 (예: 2026.12)
                   .money-kicker           "Spent" 작은 라벨
                   .money-summary-amount   큰 지출 금액 (₩253,138)
                   .money-summary-delta    지난 기간 대비 증감 문구
                   .money-budget-progress  예산 사용률 막대 + 오른쪽 % 표시
                   .money-summary-stats    3칸 타일: Budget(누르면 편집) / Left / Used
                   .money-summary-note     반복 지출 포함 안내 (있을 때만)
                 배치 CSS: src/styles/widgets/money.css "3. Overview: 합계와 예산"
                 모바일 세로 CSS: src/styles/responsive/money-mobile-portrait.css
                 색 CSS: src/styles/themes/widgets/money.css "3. Overview"
              ─────────────────────────────────────────────────────────── */}
              <section className="money-detail-card money-overview-hero money-summary-card">
                <span className="money-summary-period">{selectedRange.label}</span>
                <span className="money-kicker">Spent</span>
                <strong className="money-summary-amount">{formatWon(totalSpent)}</strong>
                <p className="money-summary-delta">
                  {getPeriodDeltaLabel(totalSpent, previousSpent)}
                </p>

                {/* [Figma] Budget Progress Bar — 채워진 폭 = budgetPercent%.
                   100% 이상이면 is-over 클래스로 경고색(테마 파일에서 지정). */}
                <div
                  className={cn(
                    "money-budget-progress",
                    budgetPercent >= 100 && "is-over"
                  )}
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={budgetPercent}
                  aria-label="Monthly budget used"
                >
                  <div className="money-budget-progress-head">
                    <span>Budget used</span>
                    <em>{budgetPercent}%</em>
                  </div>
                  <div className="money-budget-progress-track">
                    <div
                      className="money-budget-progress-fill"
                      style={{ width: `${budgetPercent}%` }}
                    />
                  </div>
                </div>

                {/* [Figma] Stat Tiles ×3 — 같은 컴포넌트(.money-stat-tile)의 3개 인스턴스.
                   첫 번째(Budget)만 버튼이라 누르면 입력칸으로 바뀌어 바로 수정한다. */}
                <div className="money-summary-stats">
                  {isBudgetEditing ? (
                    <label className="money-stat-tile is-editing">
                      <span>Budget</span>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        autoFocus
                        value={money.monthlyBudget || ""}
                        onChange={(event) =>
                          setMoneyData((prev) => ({
                            ...prev,
                            monthlyBudget: Number(event.target.value) || 0,
                          }))
                        }
                        onBlur={() => setIsBudgetEditing(false)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === "Escape") {
                            setIsBudgetEditing(false);
                          }
                        }}
                        aria-label="Monthly budget"
                      />
                    </label>
                  ) : (
                    <button
                      type="button"
                      className="money-stat-tile is-editable"
                      onClick={() => setIsBudgetEditing(true)}
                      title="Edit monthly budget"
                    >
                      <span>Budget</span>
                      <strong title={formatWon(money.monthlyBudget)}>
                        {formatWonCompact(money.monthlyBudget)}
                      </strong>
                    </button>
                  )}
                  <div className="money-stat-tile">
                    <span>Left</span>
                    <strong title={formatWon(Math.max(0, money.monthlyBudget - totalSpent))}>
                      {formatWonCompact(Math.max(0, money.monthlyBudget - totalSpent))}
                    </strong>
                  </div>
                  <div className="money-stat-tile">
                    <span>Used</span>
                    <strong>{budgetPercent}%</strong>
                  </div>
                </div>

                {recurringProjectionTransactions.length > 0 && (
                  <p className="money-summary-note">
                    Includes {recurringProjectionTransactions.length} recurring ·{" "}
                    {formatWon(recurringProjectionTotal)}
                  </p>
                )}
              </section>

              {/* ── [Figma] Overview / Insight Grid ─────────────────────────
                 레퍼런스의 "통계" 화면처럼 작은 정사각 타일 6개를 2열로 깐다.
                 각 타일 = .money-insight-tile (공통 컴포넌트), 위에 아이콘+제목, 아래 값/그래프.
                   ① Trend        지난 기간 대비 % + 하루별 지출 꺾은선   → 누르면 Spending 탭
                   ② Budget use   실제 사용률(100% 넘으면 그대로) + Total/Variable/Fixed 막대 → 누르면 예산 편집
                   ③ Categories   카테고리 미니 도넛                    → 누르면 아래 차트 카드로 스크롤
                   ④ Payment      온라인/오프라인 미니 도넛
                   ⑤ Fixed costs  고정지출 합계                        → 누르면 Recurring 탭
                   ⑥ Daily budget 남은 예산 ÷ 이번 달 남은 날
                 배치: src/styles/widgets/money.css "[Figma] Overview / Insight Grid"
                 색:   src/styles/themes/widgets/money.css 같은 이름 절
              ─────────────────────────────────────────────────────────── */}
              <div className="money-insight-grid">
                <button
                  type="button"
                  className="money-insight-tile"
                  onClick={() => setSection("spending")}
                >
                  <span className="money-insight-title">
                    <ReceiptText size={13} /> Spending trend
                  </span>
{/* KPI 카드 순서 (Handheld kpi-card-anatomy): 라벨 → 값 → 증감(방향 기호 + 비교 기간) → 추세선.
                     지출은 "줄어드는 게 좋은" 값이라 ▼ = safe 초록, ▲ = over 빨강. */}
                  <strong>{formatWonCompact(totalSpent)}</strong>
                  {previousSpent > 0 ? (
                    <span
                      className={cn(
                        "money-insight-delta",
                        totalSpent > previousSpent ? "is-up" : "is-down"
                      )}
                    >
                      {totalSpent > previousSpent ? "▲" : "▼"}{" "}
                      {Math.round((Math.abs(totalSpent - previousSpent) / previousSpent) * 100)}% vs
                      last period
                    </span>
                  ) : (
                    <span className="money-insight-delta">No previous data</span>
                  )}
                  <Sparkline values={dailySpending} />
                </button>

                <button
                  type="button"
                  className={cn("money-insight-tile", budgetPercentRaw >= 100 && "is-over")}
                  onClick={() => setIsBudgetEditing(true)}
                >
                  <span className="money-insight-title">
                    <Wallet size={13} /> Budget use
                  </span>
                  <strong>{budgetPercentRaw}%</strong>
                  <div className="money-insight-bars">
                    {[
                      { label: "Total", value: totalSpent },
                      { label: "Variable", value: variableSpent },
                      { label: "Fixed", value: fixedSpent },
                    ].map((bar) => (
                      <span key={bar.label} className="money-insight-bar">
                        <span
                          style={{
                            width: `${Math.min(
                              100,
                              money.monthlyBudget > 0 ? (bar.value / money.monthlyBudget) * 100 : 0
                            )}%`,
                          }}
                        />
                        <b>{bar.label}</b>
                      </span>
                    ))}
                  </div>
                </button>

                <button
                  type="button"
                  className="money-insight-tile"
                  onClick={(event) =>
                    event.currentTarget
                      .closest(".money-overview-grid")
                      ?.querySelector(".money-chart-card")
                      ?.scrollIntoView({ behavior: "smooth", block: "start" })
                  }
                >
                  <span className="money-insight-title">
                    <ShoppingBag size={13} /> Categories
                  </span>
                  <ProportionBar
                    segments={categoryBreakdown.map((item) => ({
                      label: item.label,
                      value: item.amount,
                      color: item.color ?? "#c3b0e9",
                    }))}
                  />
                </button>

                <div className="money-insight-tile">
                  <span className="money-insight-title">
                    <ExternalLink size={13} /> Payment
                  </span>
                  <ProportionBar
                    segments={[
                      { label: "Online", value: onlineSpent, color: flowColors.fixed },
                      { label: "Offline", value: totalSpent - onlineSpent, color: flowColors.variable },
                    ].sort((x, y) => y.value - x.value)}
                  />
                </div>

                <button
                  type="button"
                  className="money-insight-tile"
                  onClick={() => setSection("recurring")}
                >
                  <span className="money-insight-title">
                    <Repeat size={13} /> Fixed costs
                  </span>
                  <strong title={formatWon(fixedSpent)}>{formatWonCompact(fixedSpent)}</strong>
                  <em>{money.recurring.filter((item) => item.active).length} active recurring</em>
                </button>

                <div className="money-insight-tile">
                  <span className="money-insight-title">
                    <CalendarDays size={13} /> Daily budget
                  </span>
                  <strong title={formatWon(dailyBudget)}>{formatWonCompact(dailyBudget)}</strong>
                  <em>{daysLeftInMonth} days left this month</em>
                </div>
              </div>

              {/* [Figma] Overview / Money Flow 카드 — Insight 그리드 바로 아래, 전체 폭 */}
              <section className="money-detail-card money-flow-card">
                <div className="money-section-heading">
                  <div>
                    <span className="money-kicker">Flow</span>
                    <h3>Money flow</h3>
                  </div>
                </div>
                <MoneyFlowSankey budget={money.monthlyBudget} transactions={periodTransactions} />
                <div className="money-sankey-legend">
                  <span><i style={{ background: flowColors.fixed }} />Fixed</span>
                  <span><i style={{ background: flowColors.variable }} />Variable</span>
                  <span><i style={{ background: flowColors.left }} />Left</span>
                </div>
              </section>

              <section className="money-detail-card money-chart-card">
                <div className="money-section-heading">
                  <div>
                    <span className="money-kicker">Visualization</span>
                    <h3>Spending by Category</h3>
                  </div>
                  {selectedCategory && (
                    <button
                      type="button"
                      onClick={() => setSelectedCategory(null)}
                      className="money-text-button"
                    >
                      All categories
                    </button>
                  )}
                </div>

                <div className="money-chart-layout">
                  <SpendingDonut
                    items={categoryBreakdown}
                    total={totalSpent}
                    selectedCategory={selectedCategory}
                    onSelect={setSelectedCategory}
                  />
                  <CategoryLegend
                    items={categoryBreakdown}
                    selectedCategory={selectedCategory}
                    onSelect={setSelectedCategory}
                  />
                </div>
              </section>

              <section className="money-detail-card">
                <div className="money-section-heading">
                  <div>
                    <span className="money-kicker">Store</span>
                    <h3>Spending by Store</h3>
                  </div>
                </div>
                <StoreBars items={storeBreakdown} />
              </section>

              <section className="money-detail-card">
                <div className="money-section-heading">
                  <div>
                    <span className="money-kicker">
                      {selectedCategory ?? "All"} spending
                    </span>
                    <h3>Category detail</h3>
                  </div>
                </div>
                <TransactionList
                  transactions={selectedCategoryTransactions.slice(0, 8)}
                  onEdit={openTransactionEditor}
                  onEditRecurring={openRecurringEditor}
                />
              </section>
            </div>
          )}

          {section === "spending" && (
            <div className="money-spending-layout">
              <section
                className={cn(
                  "money-detail-card money-form-card money-expense-add-card",
                  !expenseFormOpen && "is-collapsed"
                )}
              >
                <div className="money-section-heading">
                  <div>
                    <span className="money-kicker">Database</span>
                    <h3>Add Expense</h3>
                    
                  </div>

                  <button
                    type="button"
                    onClick={() => setExpenseFormOpen((prev) => !prev)}
                    className="money-secondary-button money-expense-toggle"
                  >
                    {expenseFormOpen ? (
                      <X className="w-3.5 h-3.5" />
                    ) : (
                      <Plus className="w-3.5 h-3.5" />
                    )}
                    {expenseFormOpen ? "Hide" : "Add Expense"}
                  </button>
                </div>

                {/* [Figma] Quick Template Chips — 폼을 열지 않아도 항상 보인다.
                   칩 = [이름][저장 금액(있을 때)][×(Edit 모드)]. 맨 끝 Edit/Done 토글.
                   금액이 있는 칩은 누르는 즉시 기록되고, 아래 안내 문구가 2초간 보인다.
                   CSS: src/styles/widgets/money.css ".money-quick-add" */}
                <div className="money-quick-add">
                  {money.templates.map((template) => (
                    <span key={template.id} className="money-quick-chip">
                      <button type="button" onClick={() => applyQuickTemplate(template)}>
                        {template.label}
                        {template.amount ? <em>{formatWonCompact(template.amount)}</em> : null}
                      </button>
                      {isTemplateEditing && (
                        <button
                          type="button"
                          className="money-quick-chip-remove"
                          onClick={() => removeTemplate(template.id)}
                          aria-label={`Remove ${template.label} template`}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </span>
                  ))}
                  {money.templates.length > 0 && (
                    <button
                      type="button"
                      className="money-text-button"
                      onClick={() => setIsTemplateEditing((current) => !current)}
                    >
                      {isTemplateEditing ? "Done" : "Edit"}
                    </button>
                  )}
                </div>
                {quickAddedLabel && (
                  <p className="money-quick-added" role="status">
                    <Check className="w-3.5 h-3.5" /> {quickAddedLabel}
                  </p>
                )}

                {expenseFormOpen && (
                  <>

                    <form className="money-form" onSubmit={addExpense}>
                      <label>
                        <span>Name</span>
                        <input
                          value={expenseDraft.name}
                          onChange={(event) =>
                            updateExpenseDraft("name", event.target.value)
                          }
                          placeholder="Lunch, cafe, webtoon cookies..."
                        />
                      </label>

                      <label>
                        <span>Amount</span>
                        <input
                          ref={expenseAmountRef}
                          type="number"
                          min={0}
                          value={expenseDraft.amount}
                          onChange={(event) =>
                            updateExpenseDraft("amount", event.target.value)
                          }
                          placeholder="0"
                        />
                      </label>

                      <label>
                        <span>Date</span>
                        <input
                          type="date"
                          value={expenseDraft.date}
                          onChange={(event) =>
                            updateExpenseDraft("date", event.target.value)
                          }
                        />
                      </label>

                      <label>
                        <span>Category</span>
                        <CategorySelect
                          value={expenseDraft.category}
                          onChange={(value) =>
                            updateExpenseDraft("category", value)
                          }
                        />
                      </label>

                      <label>
                        <span>Subcategory</span>
                        <SubcategoryInput
                          value={expenseDraft.subcategory}
                          onChange={(value) =>
                            updateExpenseDraft("subcategory", value)
                          }
                          category={expenseDraft.category}
                          options={subcategoryOptionsByCategory[expenseDraft.category] ?? []}
                          scope="expense-add"
                        />
                      </label>

                      <label>
                        <span>Store</span>
                        <StoreInput
                          value={expenseDraft.store}
                          onChange={(value) =>
                            updateExpenseDraft("store", value)
                          }
                        />
                      </label>

                      <label>
                        <span>Channel</span>
                        <select
                          value={expenseDraft.channel}
                          onChange={(event) =>
                            updateExpenseDraft(
                              "channel",
                              event.target.value as MoneyChannel
                            )
                          }
                        >
                          <option value="online">online</option>
                          <option value="offline">offline</option>
                        </select>
                      </label>

                      <label>
                        <span>Expense Type</span>
                        <select
                          value={expenseDraft.expenseType}
                          onChange={(event) =>
                            updateExpenseDraft(
                              "expenseType",
                              event.target.value as MoneyExpenseType
                            )
                          }
                        >
                          <option value="fixed">fixed</option>
                          <option value="variable">variable</option>
                          <option value="one-time">one-time</option>
                        </select>
                      </label>

                      <label className="money-form-wide">
                        <span>Hashtags</span>
                        <input
                          value={expenseDraft.hashtags}
                          onChange={(event) =>
                            updateExpenseDraft("hashtags", event.target.value)
                          }
                          placeholder="#career #coupon #refund"
                        />
                      </label>

                      <label className="money-form-wide">
                        <span>Note</span>
                        <textarea
                          value={expenseDraft.note}
                          onChange={(event) =>
                            updateExpenseDraft("note", event.target.value)
                          }
                          placeholder="Optional memo"
                        />
                      </label>

                      <div className="money-form-wide money-editor-actions">
                        <button
                          type="button"
                          className="money-secondary-button"
                          onClick={saveDraftAsTemplate}
                          disabled={!expenseDraft.name.trim()}
                          title="Save these fields as a quick chip. With an amount, tapping the chip records it at once."
                        >
                          Save as template
                        </button>
                        <button type="submit" className="money-submit-button">
                          Add Expense
                        </button>
                      </div>
                    </form>
                  </>
                )}
              </section>

              <section className="money-detail-card money-list-card">
                <div className="money-section-heading">
                  <div>
                    <span className="money-kicker">Transactions</span>
                    <h3>Spending</h3>
                  </div>
                </div>

                <div className="money-pill-row">
                  {spendingViews.map((view) => (
                    <button
                      key={view}
                      type="button"
                      onClick={() => setSpendingView(view)}
                      className={cn("money-pill gd-hit-target", spendingView === view && "is-active")}
                    >
                      {view}
                    </button>
                  ))}
                </div>

                {expenseTagOptions.length > 0 && (
                  <div className="money-hashtag-filter-row" aria-label="Expense hashtag filters">
                    <button
                      type="button"
                      onClick={() => setSelectedExpenseTag(null)}
                      className={cn(
                        "money-pill gd-hit-target",
                        selectedExpenseTag === null && "is-active"
                      )}
                    >
                      #All
                    </button>

                    {shownExpenseTags.map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() =>
                          setSelectedExpenseTag((current) =>
                            current === tag ? null : tag
                          )
                        }
                        className={cn(
                          "money-pill gd-hit-target",
                          selectedExpenseTag === tag && "is-active"
                        )}
                      >
                        #{tag}
                      </button>
                    ))}

                    {(hiddenExpenseTagCount > 0 || showAllExpenseTags) && expenseTagOptions.length > TAG_PREVIEW_COUNT && (
                      <button
                        type="button"
                        className="money-pill money-hashtag-more gd-hit-target"
                        aria-expanded={showAllExpenseTags}
                        onClick={() => setShowAllExpenseTags((value) => !value)}
                      >
                        {showAllExpenseTags ? "Less" : `+${hiddenExpenseTagCount}`}
                      </button>
                    )}
                  </div>
                )}

                <TransactionList
                  transactions={visibleSpending}
                  onDelete={removeTransaction}
                  onEdit={openTransactionEditor}
                  onEditRecurring={openRecurringEditor}
                />

                {editingExpenseDraft && (
                  <form
                    className="money-detail-card money-expense-editor-form"
                    onSubmit={saveEditedTransaction}
                  >
                    <div className="money-section-heading">
                      <div>
                        <span className="money-kicker">Inline edit</span>
                        <h3>{editingExpenseDraft.name || "Expense"}</h3>
                        <p>
                          Save here after selecting a spending row. No floating
                          window is opened.
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={closeTransactionEditor}
                        className="money-icon-button gd-hit-target"
                        aria-label="Close expense editor"
                        title="Close"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="money-form">
                      <label>
                        <span>Name</span>
                        <input
                          value={editingExpenseDraft.name}
                          onChange={(event) =>
                            updateEditingExpenseDraft("name", event.target.value)
                          }
                        />
                      </label>

                      <label>
                        <span>Amount</span>
                        <input
                          type="number"
                          min={0}
                          value={editingExpenseDraft.amount}
                          onChange={(event) =>
                            updateEditingExpenseDraft("amount", event.target.value)
                          }
                        />
                      </label>

                      <label>
                        <span>Date</span>
                        <input
                          type="date"
                          value={editingExpenseDraft.date}
                          onChange={(event) =>
                            updateEditingExpenseDraft("date", event.target.value)
                          }
                        />
                      </label>

                      <label>
                        <span>Category</span>
                        <CategorySelect
                          value={editingExpenseDraft.category}
                          onChange={(value) =>
                            updateEditingExpenseDraft("category", value)
                          }
                        />
                      </label>

                      <label>
                        <span>Subcategory</span>
                        <SubcategoryInput
                          value={editingExpenseDraft.subcategory}
                          onChange={(value) =>
                            updateEditingExpenseDraft("subcategory", value)
                          }
                          category={editingExpenseDraft.category}
                          options={
                            subcategoryOptionsByCategory[
                              editingExpenseDraft.category
                            ] ?? []
                          }
                          scope="expense-edit"
                        />
                      </label>

                      <label>
                        <span>Store</span>
                        <StoreInput
                          value={editingExpenseDraft.store}
                          onChange={(value) =>
                            updateEditingExpenseDraft("store", value)
                          }
                        />
                      </label>

                      <label>
                        <span>Channel</span>
                        <select
                          value={editingExpenseDraft.channel}
                          onChange={(event) =>
                            updateEditingExpenseDraft(
                              "channel",
                              event.target.value as MoneyChannel
                            )
                          }
                        >
                          <option value="online">online</option>
                          <option value="offline">offline</option>
                        </select>
                      </label>

                      <label>
                        <span>Expense Type</span>
                        <select
                          value={editingExpenseDraft.expenseType}
                          onChange={(event) =>
                            updateEditingExpenseDraft(
                              "expenseType",
                              event.target.value as MoneyExpenseType
                            )
                          }
                        >
                          <option value="fixed">fixed</option>
                          <option value="variable">variable</option>
                          <option value="one-time">one-time</option>
                        </select>
                      </label>

                      <label className="money-form-wide">
                        <span>Hashtags</span>
                        <input
                          value={editingExpenseDraft.hashtags}
                          onChange={(event) =>
                            updateEditingExpenseDraft(
                              "hashtags",
                              event.target.value
                            )
                          }
                          placeholder="#career #coupon #refund"
                        />
                      </label>

                      <label className="money-form-wide">
                        <span>Note</span>
                        <textarea
                          value={editingExpenseDraft.note}
                          onChange={(event) =>
                            updateEditingExpenseDraft("note", event.target.value)
                          }
                          placeholder="Optional memo"
                        />
                      </label>
                    </div>

                    <div className="money-editor-actions">
                      {editingTransaction && (
                        <button
                          type="button"
                          onClick={() => removeTransaction(editingTransaction.id)}
                          className="money-danger-button"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Delete
                        </button>
                      )}

                      <div>
                        <button
                          type="button"
                          onClick={closeTransactionEditor}
                          className="money-secondary-button"
                        >
                          Cancel
                        </button>

                        <button type="submit" className="money-submit-button">
                          Save Expense
                        </button>
                      </div>
                    </div>
                  </form>
                )}
              </section>
            </div>
          )}

          {section === "wishlist" && (
            <div className="money-wishlist-layout">
              <section
                className={cn(
                  "money-detail-card money-form-card money-wishlist-add-card",
                  !wishlistFormOpen && "is-collapsed"
                )}
              >
                <div className="money-section-heading">
                  <div>
                    <span className="money-kicker">Wishlist</span>
                    <h3>Add Item</h3>
                    
                  </div>

                  <button
                    type="button"
                    onClick={() => setWishlistFormOpen((prev) => !prev)}
                    className="money-secondary-button money-wishlist-toggle"
                  >
                    {wishlistFormOpen ? (
                      <X className="w-3.5 h-3.5" />
                    ) : (
                      <Plus className="w-3.5 h-3.5" />
                    )}
                    {wishlistFormOpen ? "Hide" : "Add Wishlist"}
                  </button>
                </div>

                {wishlistFormOpen && (
                  <form className="money-form" onSubmit={addWishlistItem}>
                    <label>
                      <span>Name</span>
                      <input
                        value={wishlistDraft.name}
                        onChange={(event) =>
                          updateWishlistDraft("name", event.target.value)
                        }
                        placeholder="What do you want?"
                      />
                    </label>

                    <label>
                      <span>Need</span>
                      <input
                        type="number"
                        min={1}
                        max={5}
                        value={wishlistDraft.need}
                        onChange={(event) =>
                          updateWishlistDraft("need", event.target.value)
                        }
                      />
                    </label>

                    <label>
                      <span>Expected Price</span>
                      <input
                        type="number"
                        min={0}
                        value={wishlistDraft.expectedPrice}
                        onChange={(event) =>
                          updateWishlistDraft("expectedPrice", event.target.value)
                        }
                      />
                    </label>

                    <label>
                      <span>Category</span>
                      <CategorySelect
                        value={wishlistDraft.category}
                        onChange={(value) => updateWishlistDraft("category", value)}
                      />
                    </label>

                    <label>
                      <span>Subcategory</span>
                      <SubcategoryInput
                        value={wishlistDraft.subcategory}
                        onChange={(value) =>
                          updateWishlistDraft("subcategory", value)
                        }
                        category={wishlistDraft.category}
                        options={subcategoryOptionsByCategory[wishlistDraft.category] ?? []}
                        scope="wishlist-add"
                      />
                    </label>

                    <label>
                      <span>Store</span>
                      <StoreInput
                        value={wishlistDraft.store}
                        onChange={(value) => updateWishlistDraft("store", value)}
                      />
                    </label>

                    <label>
                      <span>Status</span>
                      <select
                        value={wishlistDraft.status}
                        onChange={(event) =>
                          updateWishlistDraft(
                            "status",
                            event.target.value as MoneyWishlistStatus
                          )
                        }
                      >
                        <option value="want">want</option>
                        <option value="considering">considering</option>
                        <option value="purchased">purchased</option>
                        <option value="dropped">dropped</option>
                      </select>
                    </label>

                    <label>
                      <span>URL</span>
                      <input
                        value={wishlistDraft.url}
                        onChange={(event) =>
                          updateWishlistDraft("url", event.target.value)
                        }
                        placeholder="https://"
                      />
                    </label>

                    <label className="money-form-wide">
                      <span>Reason</span>
                      <textarea
                        value={wishlistDraft.reason}
                        onChange={(event) =>
                          updateWishlistDraft("reason", event.target.value)
                        }
                        placeholder="Why do you want it?"
                      />
                    </label>

                    <label className="money-form-wide">
                      <span>Images</span>
                      <textarea
                        value={wishlistDraft.images}
                        onChange={(event) =>
                          updateWishlistDraft("images", event.target.value)
                        }
                        placeholder="Image URLs, one per line"
                      />
                    </label>

                    <button type="submit" className="money-submit-button">
                      Add Wishlist
                    </button>
                  </form>
                )}
              </section>

              <section className="money-detail-card money-list-card">
                <div className="money-section-heading">
                  <div>
                    <span className="money-kicker">Saved items</span>
                    <h3>Wishlist</h3>
                  </div>
                </div>

                <div className="money-pill-row">
                  {wishlistViews.map((view) => (
                    <button
                      key={view}
                      type="button"
                      onClick={() => setWishlistView(view)}
                      className={cn("money-pill gd-hit-target", wishlistView === view && "is-active")}
                    >
                      {view}
                    </button>
                  ))}
                </div>

                <div className="money-wishlist-list">
                  {filteredWishlist.length === 0 ? (
                    <div className="money-empty">No wishlist items.</div>
                  ) : (
                    filteredWishlist.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setSelectedWishlistId(item.id)}
                        className={cn(
                          "money-wishlist-card",
                          selectedWishlistId === item.id && "is-selected"
                        )}
                      >
                        <div className="money-wishlist-image">
                          {item.images[0] ? (
                            <img src={item.images[0]} alt="" />
                          ) : (
                            <Heart className="w-4 h-4" />
                          )}
                        </div>

                        <div className="money-wishlist-copy">
                          <strong>{item.name}</strong>
                          <Stars value={item.need} />
                          <span>
                            {item.expectedPrice
                              ? formatWon(item.expectedPrice)
                              : "No price"}{" "}
                            · {item.store ?? "No store"}
                          </span>
                        </div>

                        <em>{getDaysSince(item.addedAt)}d</em>
                      </button>
                    ))
                  )}
                </div>
              </section>

              <section className="money-detail-card money-wishlist-detail">
                {selectedWishlist ? (
                  <>
                    <div className="money-section-heading">
                      <div>
                        <span className="money-kicker">Wishlist detail</span>
                        <h3>{selectedWishlist.name}</h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedWishlistId(null)}
                        className="money-icon-button gd-hit-target"
                        title="Close wishlist detail"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="money-image-gallery">
                      {selectedWishlist.images.length === 0 ? (
                        <div className="money-image-empty">No images</div>
                      ) : (
                        selectedWishlist.images.map((image) => (
                          <img key={image} src={image} alt="" />
                        ))
                      )}
                    </div>

                    <div className="money-detail-fields">
                      <label>
                        <span>Name</span>
                        <input
                          value={selectedWishlist.name}
                          onChange={(event) =>
                            updateWishlistItem(selectedWishlist.id, {
                              name: event.target.value,
                            })
                          }
                        />
                      </label>

                      <label>
                        <span>Need</span>
                        <input
                          type="number"
                          min={1}
                          max={5}
                          value={selectedWishlist.need}
                          onChange={(event) =>
                            updateWishlistItem(selectedWishlist.id, {
                              need: Number(event.target.value) || 1,
                            })
                          }
                        />
                      </label>

                      <label>
                        <span>Expected</span>
                        <input
                          type="number"
                          min={0}
                          value={selectedWishlist.expectedPrice ?? ""}
                          onChange={(event) =>
                            updateWishlistItem(selectedWishlist.id, {
                              expectedPrice:
                                event.target.value === ""
                                  ? undefined
                                  : Number(event.target.value),
                            })
                          }
                        />
                      </label>

                      <label>
                        <span>Store</span>
                        <StoreInput
                          value={selectedWishlist.store ?? ""}
                          onChange={(value) =>
                            updateWishlistItem(selectedWishlist.id, {
                              store: value,
                            })
                          }
                        />
                      </label>

                      <label>
                        <span>URL</span>
                        <input
                          value={selectedWishlist.url ?? ""}
                          onChange={(event) =>
                            updateWishlistItem(selectedWishlist.id, {
                              url: event.target.value,
                            })
                          }
                        />
                      </label>

                      <label className="money-form-wide">
                        <span>Reason</span>
                        <textarea
                          value={selectedWishlist.reason}
                          onChange={(event) =>
                            updateWishlistItem(selectedWishlist.id, {
                              reason: event.target.value,
                            })
                          }
                        />
                      </label>
                    </div>

                    <div className="money-wishlist-actions">
                      {selectedWishlist.url && (
                        <a
                          href={selectedWishlist.url}
                          target="_blank"
                          rel="noreferrer"
                          className="money-secondary-button"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          Open URL
                        </a>
                      )}

                      <button
                        type="button"
                        onClick={() => openPurchaseDialog(selectedWishlist)}
                        className="money-submit-button"
                        disabled={selectedWishlist.status === "purchased"}
                      >
                        {selectedWishlist.status === "purchased"
                          ? "Already purchased"
                          : "Purchased"}
                      </button>

                      <button
                        type="button"
                        onClick={() => removeWishlistItem(selectedWishlist.id)}
                        className="money-danger-button"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="money-empty">Select a wishlist item to edit.</div>
                )}
              </section>
            </div>
          )}

          {/* ── [Figma] Budget 탭 ─────────────────────────────────────
             레퍼런스 "예산" 화면. 두 카드로 구성:
               ① Category budgets: 예산이 있는(또는 이번 기간에 쓴) 카테고리 행 목록
                  행 = [색 아이콘][이름 / 쓴 돈 · 예산][상태 배지][연필]
                       [━━━━━━ 사용률 막대 ━━━━━━]
                  상태 배지: Safe(<70%) · Caution(70~99%) · Over(100%+)
                  연필(또는 행)을 누르면 그 자리에서 예산 금액을 고친다.
               ② Manage categories: 카테고리 이름·색·예산 편집, 추가, 삭제
             배치: src/styles/widgets/money.css "9. Budget"
             색:   src/styles/themes/widgets/money.css "9. Budget"
             모바일 세로: src/styles/responsive/money-mobile-portrait.css "H. Budget"
          ─────────────────────────────────────────────────────────── */}
          {section === "budget" && (
            <div className="money-budget-layout">
              <section className="money-detail-card money-list-card">
                <div className="money-section-heading">
                  <div>
                    <span className="money-kicker">{selectedRange.label}</span>
                    <h3>Category budgets</h3>
                  </div>
                </div>

                <div className="money-category-budget-list">
                  {money.categories
                    .map((category) => {
                      const spent = getTotalAmount(
                        periodTransactions.filter((item) => item.category === category.id)
                      );
                      return { category, spent, budget: category.budget ?? 0 };
                    })
                    .filter((row) => row.budget > 0 || row.spent > 0)
                    .sort((a, b) => (b.budget > 0 ? 1 : 0) - (a.budget > 0 ? 1 : 0) || b.spent - a.spent)
                    .map(({ category, spent, budget }) => {
                      const percent = budget > 0 ? Math.round((spent / budget) * 100) : 0;
                      const status =
                        budget <= 0 ? "none" : percent >= 100 ? "over" : percent >= 70 ? "caution" : "safe";
                      const isEditing = editingCategoryBudgetId === category.id;
                      return (
                        <article
                          key={category.id}
                          className={cn("money-category-budget-row", `is-${status}`)}
                          style={{ "--money-color": category.color } as CSSProperties}
                        >
                          <span className="money-category-budget-icon" aria-hidden="true">
                            {category.label.slice(0, 1)}
                          </span>
                          <button
                            type="button"
                            className="money-category-budget-copy"
                            onClick={() => setEditingCategoryBudgetId(isEditing ? null : category.id)}
                          >
                            <strong>{category.label}</strong>
                            <span>
                              {formatWon(spent)}
                              {budget > 0 ? ` / ${formatWon(budget)}` : " · no budget"}
                            </span>
                          </button>
                          {status !== "none" && (
                            /* 배지 = 아이콘 + 글자 (색만으로 상태를 전하지 않는다) */
                            <em className="money-category-budget-badge">
                              {status === "over" ? (
                                <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                              ) : status === "caution" ? (
                                <AlertCircle className="w-3 h-3" aria-hidden="true" />
                              ) : (
                                <Check className="w-3 h-3" aria-hidden="true" />
                              )}
                              {status === "over" ? "Over" : status === "caution" ? "Caution" : "Safe"}
                            </em>
                          )}
                          <button
                            type="button"
                            className="money-icon-button gd-hit-target"
                            onClick={() => setEditingCategoryBudgetId(isEditing ? null : category.id)}
                            title={`Edit ${category.label} budget`}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          {budget > 0 && (
                            <span className="money-category-budget-track" aria-hidden="true">
                              <span style={{ width: `${Math.min(100, percent)}%` }} />
                            </span>
                          )}
                          {isEditing && (
                            <label className="money-category-budget-editor">
                              <span>Monthly budget</span>
                              <input
                                type="number"
                                inputMode="numeric"
                                min={0}
                                autoFocus
                                value={category.budget || ""}
                                placeholder="0 = no budget"
                                onChange={(event) =>
                                  updateCategory(category.id, {
                                    budget: Math.max(0, Number(event.target.value) || 0),
                                  })
                                }
                                onKeyDown={(event) => {
                                  if (event.key === "Enter") setEditingCategoryBudgetId(null);
                                }}
                              />
                            </label>
                          )}
                        </article>
                      );
                    })}
                  {money.categories.every((category) => !category.budget) && (
                    <div className="money-empty">
                      No category budgets yet. Set one below in Manage categories.
                    </div>
                  )}
                </div>
              </section>

              <section className="money-detail-card money-form-card">
                <div className="money-section-heading">
                  <div>
                    <span className="money-kicker">Categories</span>
                    <h3>Manage categories</h3>
                  </div>
                </div>

                {/* [Figma] Category Manage Row: [색 선택][이름 입력][예산 입력][삭제] */}
                <div className="money-category-manage-list">
                  {money.categories.map((category) => (
                    <div key={category.id} className="money-category-manage-row">
                      <input
                        type="color"
                        value={category.color}
                        onChange={(event) => updateCategory(category.id, { color: event.target.value })}
                        aria-label={`${category.label} color`}
                      />
                      <input
                        value={category.label}
                        onChange={(event) => updateCategory(category.id, { label: event.target.value })}
                        onBlur={(event) =>
                          updateCategory(category.id, {
                            label: event.target.value.trim() || category.id,
                          })
                        }
                        aria-label="Category name"
                      />
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        value={category.budget || ""}
                        placeholder="No budget"
                        onChange={(event) =>
                          updateCategory(category.id, {
                            budget: Math.max(0, Number(event.target.value) || 0),
                          })
                        }
                        aria-label={`${category.label} monthly budget`}
                      />
                      {category.id === "Other" ? (
                        <span className="money-category-manage-spacer" />
                      ) : (
                        <button
                          type="button"
                          className="money-icon-button gd-hit-target"
                          onClick={() => removeCategory(category.id)}
                          title={`Delete ${category.label}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                <form className="money-category-add" onSubmit={addCategory}>
                  <input
                    value={newCategoryLabel}
                    onChange={(event) => setNewCategoryLabel(event.target.value)}
                    placeholder="New category (e.g. Pets)"
                    aria-label="New category name"
                  />
                  <button type="submit" className="money-submit-button" disabled={!newCategoryLabel.trim()}>
                    <Plus className="w-3.5 h-3.5" /> Add
                  </button>
                </form>
              </section>
            </div>
          )}

          {section === "recurring" && (
            <div className="money-recurring-layout">
              <section className="money-detail-card money-form-card">
                <div className="money-section-heading">
                  <div>
                    <span className="money-kicker">Fixed costs</span>
                    <h3>Add Recurring</h3>
                  </div>
                </div>

                <form className="money-form" onSubmit={addRecurring}>
                  <label>
                    <span>Name</span>
                    <input
                      value={recurringDraft.name}
                      onChange={(event) =>
                        updateRecurringDraft("name", event.target.value)
                      }
                      placeholder="Phone, subscription..."
                    />
                  </label>

                  <label>
                    <span>Amount</span>
                    <input
                      type="number"
                      min={0}
                      value={recurringDraft.amount}
                      onChange={(event) =>
                        updateRecurringDraft("amount", event.target.value)
                      }
                    />
                  </label>

                  <label>
                    <span>Category</span>
                    <CategorySelect
                      value={recurringDraft.category}
                      onChange={(value) => updateRecurringDraft("category", value)}
                    />
                  </label>

                  <label>
                    <span>Subcategory</span>
                    <SubcategoryInput
                      value={recurringDraft.subcategory}
                      onChange={(value) =>
                        updateRecurringDraft("subcategory", value)
                      }
                      category={recurringDraft.category}
                      options={subcategoryOptionsByCategory[recurringDraft.category] ?? []}
                      scope="recurring-add"
                    />
                  </label>

                  <RecurringScheduleFields
                    startDate={recurringDraft.startDate}
                    intervalCount={recurringDraft.intervalCount}
                    intervalUnit={recurringDraft.intervalUnit}
                    onChange={(patch) =>
                      setRecurringDraft((prev) => ({ ...prev, ...patch }))
                    }
                  />

                  <label className="money-toggle-label">
                    <input
                      type="checkbox"
                      checked={recurringDraft.active}
                      onChange={(event) =>
                        updateRecurringDraft("active", event.target.checked)
                      }
                    />
                    <span>Active</span>
                  </label>

                  <button type="submit" className="money-submit-button">
                    Add Recurring
                  </button>
                </form>
              </section>

              <section className="money-detail-card money-list-card">
                <div className="money-section-heading">
                  <div>
                    <span className="money-kicker">Prepared model</span>
                    <h3>Recurring</h3>
                  </div>
                </div>

                <div className="money-recurring-list">
                  {money.recurring.map((item) => (
                    /* [Figma] Recurring Row — Default / Editing 두 상태
                       Default: 이름·메타·금액·Active 토글·삭제. 행(이름 영역)을 누르면 Editing.
                       Editing: 행 아래에 .money-recurring-editor 폼이 펼쳐지고 바로 값이 저장된다.
                       CSS: src/styles/widgets/money.css "8. Recurring" */
                    <article
                      key={item.id}
                      className={cn(
                        "money-recurring-row",
                        editingRecurringId === item.id && "is-editing"
                      )}
                    >
                      <button
                        type="button"
                        className="money-recurring-main"
                        onClick={() => openRecurringEditor(item.id)}
                        title="Edit recurring expense"
                      >
                        <strong>{item.name}</strong>
                        <span>
                          {item.category}
                          {item.subcategory ? ` · ${item.subcategory}` : ""}
                        </span>
                        {/* [Figma] Recurring Row / Schedule line — 주기 + 다음 결제일 */}
                        <span className="money-recurring-schedule">
                          {getRecurringScheduleLabel(item)}
                          {item.active && getNextRecurringDate(item)
                            ? ` · next ${getNextRecurringDate(item)}`
                            : ""}
                        </span>
                      </button>

                      <strong>{formatWon(item.amount)}</strong>

                      <button
                        type="button"
                        onClick={() =>
                          updateRecurring(item.id, {
                            active: !item.active,
                          })
                        }
                        className={cn("money-pill gd-hit-target", item.active && "is-active")}
                      >
                        {item.active ? "Active" : "Paused"}
                      </button>

                      <button
                        type="button"
                        onClick={() => removeRecurring(item.id)}
                        className="money-icon-button gd-hit-target"
                        title="Delete recurring expense"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>

                      {editingRecurringId === item.id && (
                        <div className="money-form money-recurring-editor">
                          <label>
                            <span>Name</span>
                            <input
                              value={item.name}
                              onChange={(event) =>
                                updateRecurring(item.id, { name: event.target.value })
                              }
                            />
                          </label>
                          <label>
                            <span>Amount</span>
                            <input
                              type="number"
                              inputMode="numeric"
                              min={0}
                              value={item.amount || ""}
                              onChange={(event) =>
                                updateRecurring(item.id, {
                                  amount: Number(event.target.value) || 0,
                                })
                              }
                            />
                          </label>
                          <label>
                            <span>Category</span>
                            <CategorySelect
                              value={item.category}
                              onChange={(value) =>
                                updateRecurring(item.id, { category: value })
                              }
                            />
                          </label>
                          <label>
                            <span>Subcategory</span>
                            <SubcategoryInput
                              value={item.subcategory ?? ""}
                              onChange={(value) =>
                                updateRecurring(item.id, { subcategory: value })
                              }
                              category={item.category}
                              options={subcategoryOptionsByCategory[item.category] ?? []}
                              scope={`recurring-edit-${item.id}`}
                            />
                          </label>
                          <RecurringScheduleFields
                            startDate={item.startDate ?? ""}
                            intervalCount={String(item.intervalCount ?? 1)}
                            intervalUnit={item.intervalUnit ?? "month"}
                            onChange={(patch) =>
                              updateRecurring(item.id, {
                                ...(patch.startDate !== undefined && {
                                  startDate: patch.startDate || undefined,
                                  ...(patch.startDate && {
                                    billingDay: parseInputDate(patch.startDate).getDate(),
                                  }),
                                }),
                                ...(patch.intervalCount !== undefined && {
                                  intervalCount: Math.max(1, Number(patch.intervalCount) || 1),
                                }),
                                ...(patch.intervalUnit && { intervalUnit: patch.intervalUnit }),
                              })
                            }
                          />
                          <button
                            type="button"
                            className="money-submit-button"
                            onClick={() => setEditingRecurringId(null)}
                          >
                            Done
                          </button>
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              </section>
            </div>
          )}
        </div>

        {purchaseItem && purchaseDraft && (
          <div className="money-purchase-layer">
            <form className="money-purchase-dialog" onSubmit={confirmPurchase}>
              <div className="money-section-heading">
                <div>
                  <span className="money-kicker">Purchase</span>
                  <h3>{purchaseItem.name}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPurchaseItemId(null);
                    setPurchaseDraft(null);
                  }}
                  className="money-icon-button gd-hit-target"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <label>
                <span>Actual price</span>
                <input
                  type="number"
                  min={0}
                  value={purchaseDraft.actualPrice}
                  onChange={(event) =>
                    setPurchaseDraft((prev) =>
                      prev
                        ? {
                            ...prev,
                            actualPrice: event.target.value,
                          }
                        : prev
                    )
                  }
                />
              </label>

              <label>
                <span>Purchased date</span>
                <input
                  type="date"
                  value={purchaseDraft.purchasedDate}
                  onChange={(event) =>
                    setPurchaseDraft((prev) =>
                      prev
                        ? {
                            ...prev,
                            purchasedDate: event.target.value,
                          }
                        : prev
                    )
                  }
                />
              </label>

              <label>
                <span>Store</span>
                <StoreInput
                  value={purchaseDraft.store}
                  onChange={(value) =>
                    setPurchaseDraft((prev) =>
                      prev
                        ? {
                            ...prev,
                            store: value,
                          }
                        : prev
                    )
                  }
                />
              </label>

              <label>
                <span>Category</span>
                <CategorySelect
                  value={purchaseDraft.category}
                  onChange={(value) =>
                    setPurchaseDraft((prev) =>
                      prev
                        ? {
                            ...prev,
                            category: value,
                            subcategory: (subcategoryOptionsByCategory[value] ?? [])[0] ?? "",
                          }
                        : prev
                    )
                  }
                />
              </label>

              <label>
                <span>Subcategory</span>
                <SubcategoryInput
                  value={purchaseDraft.subcategory}
                  onChange={(value) =>
                    setPurchaseDraft((prev) =>
                      prev
                        ? {
                            ...prev,
                            subcategory: value,
                          }
                        : prev
                    )
                  }
                  category={purchaseDraft.category}
                  options={subcategoryOptionsByCategory[purchaseDraft.category] ?? []}
                  scope="purchase"
                />
              </label>

              <button type="submit" className="money-submit-button">
                <Check className="w-3.5 h-3.5" />
                Confirm purchase
              </button>
            </form>
          </div>
        )}
      </GlassCard>
  );

  return isFullView
    ? createPortal(
        <div className="money-full-view-layer" role="dialog" aria-modal="true" aria-label="Money full view">
          {moneyCard}
        </div>,
        document.body
      )
    : moneyCard;
};
