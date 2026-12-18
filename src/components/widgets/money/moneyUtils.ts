/**
 * ============================================================
 * [Money Utilities] Catalogs + Migration + Finance Calculations
 * ============================================================
 * Consumer: src/components/widgets/MoneyWidget.tsx
 * Types: src/types/money.ts
 * Persistence key는 MoneyWidget의 useLocalStorage(glassday.money)가 소유한다.
 *
 * 역할:
 * - Category/subcategory/store/quick-add catalog
 * - legacy Money shape -> current MoneyData normalization
 * - 월별 total, donut/store breakdown, list filter/group 계산
 * - Wishlist Purchased -> Transaction 연결 record 생성
 *
 * Figma에서 chart/legend/list에 보이는 금액과 색상은 이 helper 결과를 사용한다.
 * ============================================================
 */
import type {
  LegacyMoneyData,
  MoneyBreakdownItem,
  MoneyCategory,
  MoneyCategoryDefinition,
  MoneyData,
  MoneyExpenseType,
  MoneyQuickTemplate,
  MoneyRecurringExpense,
  MoneySpendingView,
  MoneyStorageShape,
  MoneyTransaction,
  MoneyWishlistItem,
  MoneyWishlistView,
} from "../../../types/money";

/* =========================================================
   1. Category and preset catalogs
   Category answers "what the money was for"; store answers "where it was paid".
   Keep those concepts separate so charts do not mix stores with categories.
========================================================= */

/* Donut palette
   A muted full-spectrum pastel set keeps adjacent categories identifiable
   without using loud primary colors. / 색 순서는 category ID와 함께 고정되어
   월이 바뀌어도 같은 지출 종류가 항상 같은 색으로 보입니다. */
export const moneyCategories: MoneyCategoryDefinition[] = [
  {
    id: "Food",
    label: "Food",
    color: "#F7D9C4",
    subcategories: ["Lunch", "Cafe", "Convenience", "Delivery", "Snack", "Dining"],
  },
  {
    id: "Fashion",
    label: "Fashion",
    color: "#DBD0F0",
    subcategories: ["Top", "Bottom", "Outerwear", "Shoes", "Bag", "Accessories"],
  },
  {
    id: "Beauty",
    label: "Beauty",
    color: "#F2C6DE",
    subcategories: ["Makeup", "Skincare", "Hair", "Nail", "Beauty Care"],
  },
  {
    id: "Living",
    label: "Living",
    color: "#C9E4DE",
    subcategories: ["Household", "Organization", "Supplies"],
  },
  {
    id: "Digital",
    label: "Digital",
    color: "#8EECF5",
    subcategories: ["Device", "PC Accessory", "Phone Accessory", "Charger / Adapter"],
  },
  {
    id: "Transport",
    label: "Transport",
    color: "#A3C4F3",
    subcategories: [],
  },
  {
    id: "Fixed",
    label: "Fixed",
    color: "#BCD4E6",
    subcategories: ["Phone", "Subscription"],
  },
  {
    id: "Study",
    label: "Study",
    color: "#FAEDCB",
    subcategories: ["Book", "Workbook", "Exam"],
  },
  {
    id: "Content",
    label: "Content",
    color: "#CFBAF0",
    subcategories: ["Webtoon", "Game"],
  },
  {
    id: "Gift",
    label: "Gift",
    color: "#F9C6C9",
    subcategories: [],
  },
  {
    id: "Other",
    label: "Other",
    color: "#D2D2CF",
    subcategories: [],
  },
];

export const moneyCategoryIds = moneyCategories.map((category) => category.id);

/* ── 현재 사용 중인 카테고리 목록 (사용자 편집본) ─────────────────────
   카테고리는 이제 사용자가 추가·수정·삭제할 수 있어 MoneyData.categories 에 저장된다.
   그런데 getCategoryDefinition / getCategoryBreakdown 같은 순수 함수는 여러 곳에서
   인자 없이 불린다. 그래서 MoneyWidget 이 렌더할 때마다 setActiveMoneyCategories 로
   현재 목록을 알려주고, 이 함수들은 그 목록을 읽는다. (화면에 Money 위젯은 하나뿐) */
let activeMoneyCategories: MoneyCategoryDefinition[] = moneyCategories;

export const setActiveMoneyCategories = (categories: MoneyCategoryDefinition[]) => {
  activeMoneyCategories = categories.length > 0 ? categories : moneyCategories;
};

export const getActiveMoneyCategories = () => activeMoneyCategories;

/* 새 카테고리 색 후보 (파스텔, 기존 색과 겹치지 않게 차례로 씀) */
export const moneyCategoryColorPalette = [
  "#F7D9C4", "#DBD0F0", "#F2C6DE", "#C9E4DE", "#8EECF5", "#A3C4F3",
  "#BCD4E6", "#FAEDCB", "#CFBAF0", "#F9C6C9", "#B8D99A", "#F5BD8C",
];

export const moneyStoreDefaults = [
  "Coupang",
  "Ably",
  "Musinsa",
  "Olive Young",
  "Naver Store",
  "AliExpress",
  "Temu",
  "Offline",
  "Other",
];

const normalizeComparableLabel = (value: string) =>
  value
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, "")
    .replace(/[·.]/g, "");

// 사용자가 한국어로 적은 가맹점 이름(쿠팡, 무신사 …)을 영어 표기로 묶어 주는 표.
// 화면 문구가 아니라 "입력 해석"용이라 한글 키를 그대로 둔다 (앱 언어 영어 규칙의 예외).
const moneyLabelAliases = new Map<string, string>(
  [
    ["쿠팡", "Coupang"],
    ["coupang", "Coupang"],
    ["에이블리", "Ably"],
    ["ably", "Ably"],
    ["무신사", "Musinsa"],
    ["무신사스토어", "Musinsa"],
    ["musinsa", "Musinsa"],
    ["musinsastore", "Musinsa"],
    ["올리브영", "Olive Young"],
    ["oliveyoung", "Olive Young"],
  ].map(([alias, canonical]) => [normalizeComparableLabel(alias), canonical])
);

export const normalizeMoneyLabel = (value: string) => {
  const trimmed = value.trim();
  if (!trimmed) return "";

  return moneyLabelAliases.get(normalizeComparableLabel(trimmed)) ?? trimmed;
};

export const normalizeMoneyHashtags = (value: string | string[] | undefined) => {
  const rawItems = Array.isArray(value) ? value : (value ?? "").split(/[,\s]+/);
  const seen = new Set<string>();

  return rawItems.reduce<string[]>((tags, item) => {
    const normalized = item.trim().replace(/^#+/, "");
    if (!normalized || seen.has(normalized.toLowerCase())) return tags;

    seen.add(normalized.toLowerCase());
    tags.push(normalized);
    return tags;
  }, []);
};

export const spendingViews: MoneySpendingView[] = [
  "All",
  "Purchases",
  "Food",
  "Fixed",
  "Shopping",
  "Gift",
];

export const wishlistViews: MoneyWishlistView[] = [
  "All",
  "★★★★★",
  "Recent",
  "Purchased",
];

export const quickExpenseTemplates: Omit<MoneyQuickTemplate, "id">[] = [
  {
    label: "Coffee",
    name: "Coffee",
    category: "Food",
    subcategory: "Cafe",
    store: "Offline",
    expenseType: "variable" as const,
  },
  {
    label: "Lunch",
    name: "Lunch",
    category: "Food",
    subcategory: "Lunch",
    store: "Offline",
    expenseType: "variable" as const,
  },
  {
    label: "Convenience",
    name: "Convenience store",
    category: "Food",
    subcategory: "Convenience",
    store: "Offline",
    expenseType: "variable" as const,
  },
  {
    label: "Transport",
    name: "Transport",
    category: "Transport",
    subcategory: "",
    store: "Offline",
    expenseType: "variable" as const,
  },
  {
    label: "Webtoon",
    name: "Naver Webtoon cookies",
    category: "Content",
    subcategory: "Webtoon",
    store: "Naver Store",
    expenseType: "one-time" as const,
  },
];

/* =========================================================
   2. Formatting, ids, and date helpers
   These helpers are UI-safe and have no React dependency.
========================================================= */

/* 카테고리 id 로 쓸 수 있는 값인지. 사용자 카테고리도 있으니 "비어 있지 않은 문자열"이면 통과 */
const isMoneyCategory = (value: unknown): value is MoneyCategory => {
  return typeof value === "string" && value.trim().length > 0;
};

const getToday = () => new Date().toISOString().slice(0, 10);

const getIsoNow = () => new Date().toISOString();

const createSampleTransaction = (
  id: string,
  name: string,
  amount: number,
  date: string,
  category: MoneyCategory,
  subcategory: string,
  store: string,
  expenseType: MoneyExpenseType
): MoneyTransaction => ({
  id,
  name,
  amount,
  date,
  category,
  subcategory,
  store,
  channel: store === "Offline" ? "offline" : "online",
  expenseType,
  createdAt: getIsoNow(),
  updatedAt: getIsoNow(),
});

export const createId = (prefix: string) => {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `${prefix}-${crypto.randomUUID()}`;
  }

  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
};

export const formatWon = (value: number) => {
  return `₩${Math.round(value).toLocaleString("ko-KR")}`;
};

export const parseMoneyAmount = (value: string) => {
  const parsed = Number(value.replace(/[^\d.-]/g, ""));
  return Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
};

export const getMonthLabel = (monthKey: string) => {
  const [year, month] = monthKey.split("-");
  return `${year}.${month}`;
};

/* id → 카테고리 정의. 삭제된 카테고리를 쓰던 예전 지출은 회색 + id 이름으로 보여준다. */
export const getCategoryDefinition = (category: MoneyCategory): MoneyCategoryDefinition => {
  return (
    activeMoneyCategories.find((definition) => definition.id === category) ?? {
      id: category,
      label: category,
      color: "#D2D2CF",
      subcategories: [],
    }
  );
};

export const getSubcategories = (category: MoneyCategory) => {
  return getCategoryDefinition(category).subcategories;
};

/* =========================================================
   3. Default data and legacy migration
   Existing users may already have "glassday.money" from the old savings widget.
   normalizeMoneyData preserves the old monthlyGoal as the new monthlyBudget and
   falls back to seeded transactions/wishlist only when the new arrays are absent.
========================================================= */

const defaultTransactions = (): MoneyTransaction[] => {
  const today = getToday();
  const month = today.slice(0, 8);

  return [
    createSampleTransaction(
      "money-transaction-lunch",
      "Lunch",
      12000,
      `${month}03`,
      "Food",
      "Lunch",
      "Offline",
      "variable"
    ),
    createSampleTransaction(
      "money-transaction-cafe",
      "Cafe",
      5800,
      `${month}06`,
      "Food",
      "Cafe",
      "Offline",
      "variable"
    ),
    createSampleTransaction(
      "money-transaction-phone",
      "Phone bill",
      69000,
      `${month}10`,
      "Fixed",
      "Phone",
      "Other",
      "fixed"
    ),
    createSampleTransaction(
      "money-transaction-webtoon",
      "Naver Webtoon cookies",
      9900,
      `${month}12`,
      "Content",
      "Webtoon",
      "Naver Store",
      "one-time"
    ),
    createSampleTransaction(
      "money-transaction-workbook",
      "Actuarial workbook",
      32000,
      `${month}15`,
      "Study",
      "Workbook",
      "Offline",
      "one-time"
    ),
  ];
};

const defaultWishlist = (): MoneyWishlistItem[] => [
  {
    id: "money-wishlist-keyboard",
    name: "Compact keyboard",
    reason: "Desk setup upgrade",
    need: 4,
    expectedPrice: 79000,
    category: "Digital",
    subcategory: "PC Accessory",
    store: "Naver Store",
    url: "",
    images: [],
    status: "considering",
    addedAt: getToday(),
  },
];

const defaultRecurring = (): MoneyRecurringExpense[] => [
  {
    id: "money-recurring-phone",
    name: "Phone",
    amount: 69000,
    category: "Fixed",
    subcategory: "Phone",
    billingDay: 10,
    active: true,
  },
];

export const defaultMoneyData: MoneyData = {
  version: 2,
  monthlyBudget: 1000000,
  transactions: defaultTransactions(),
  wishlist: defaultWishlist(),
  recurring: defaultRecurring(),
  categories: moneyCategories.map((category) => ({ ...category, budget: 0 })),
  templates: quickExpenseTemplates.map((template, index) => ({
    ...template,
    id: `money-template-default-${index}`,
  })),
  updatedAt: getIsoNow(),
};

const getTransactionRecoverySeed = (
  transaction: MoneyTransaction,
  index: number
) =>
  [
    index,
    transaction.name,
    transaction.amount,
    transaction.date,
    transaction.category,
    transaction.subcategory ?? "",
    transaction.store ?? "",
    transaction.channel ?? "",
    transaction.expenseType ?? "",
    transaction.note ?? "",
    (transaction.hashtags ?? []).join(","),
    transaction.createdAt ?? "",
  ].join("\u001f");

const createStableRecoveryId = (
  transaction: MoneyTransaction,
  index: number
) => {
  const seed = getTransactionRecoverySeed(transaction, index);
  let hash = 0;

  for (let charIndex = 0; charIndex < seed.length; charIndex += 1) {
    hash = (hash * 31 + seed.charCodeAt(charIndex)) | 0;
  }

  return `money-transaction-recovered-${index}-${Math.abs(hash).toString(36)}`;
};

const getTransactionDuplicateKey = (transaction: MoneyTransaction) =>
  [
    transaction.id ?? "",
    transaction.name,
    transaction.amount,
    transaction.date,
    transaction.category,
    transaction.subcategory ?? "",
    transaction.store ?? "",
    transaction.channel ?? "",
    transaction.expenseType ?? "",
    transaction.note ?? "",
    (transaction.hashtags ?? []).join(","),
    transaction.wishlistItemId ?? "",
    transaction.createdAt ?? "",
  ].join("\u001f");

const normalizeTransaction = (
  transaction: MoneyTransaction,
  index: number,
  usedIds: Set<string>
): MoneyTransaction => {
  const rawId =
    typeof transaction.id === "string" ? transaction.id.trim() : "";
  let id = rawId;

  /* Storage repair:
     Older or repeated writes can leave rows without an id or with the same id.
     Each visible row must own one stable id so deleting one row cannot delete
     every duplicated-looking row. / id가 비거나 겹쳐도 삭제 기준은 항상 한
     행만 가리키도록 복구 id를 붙인다. */
  if (!id || usedIds.has(id)) {
    id = createStableRecoveryId(transaction, index);
  }

  while (usedIds.has(id)) {
    id = `${id}-next`;
  }

  usedIds.add(id);

  return {
    ...transaction,
    id,
    amount: Number.isFinite(transaction.amount) ? transaction.amount : 0,
    category: isMoneyCategory(transaction.category) ? transaction.category : "Other",
    subcategory: transaction.subcategory
      ? normalizeMoneyLabel(transaction.subcategory)
      : undefined,
    store: transaction.store ? normalizeMoneyLabel(transaction.store) : undefined,
    expenseType: transaction.expenseType ?? "one-time",
    hashtags: normalizeMoneyHashtags(transaction.hashtags),
    createdAt: transaction.createdAt ?? getIsoNow(),
    updatedAt: transaction.updatedAt ?? transaction.createdAt ?? getIsoNow(),
  };
};

const normalizeTransactions = (
  transactions: MoneyTransaction[]
): MoneyTransaction[] => {
  const seenDuplicateRows = new Set<string>();
  const usedIds = new Set<string>();

  return transactions.reduce<MoneyTransaction[]>((items, transaction, index) => {
    const duplicateKey = getTransactionDuplicateKey(transaction);

    if (seenDuplicateRows.has(duplicateKey)) {
      return items;
    }

    seenDuplicateRows.add(duplicateKey);
    items.push(normalizeTransaction(transaction, index, usedIds));
    return items;
  }, []);
};

const normalizeWishlistItem = (item: MoneyWishlistItem): MoneyWishlistItem => ({
  ...item,
  images: Array.isArray(item.images) ? item.images : [],
  need: Math.min(5, Math.max(1, Math.round(item.need || 3))),
  status: item.status ?? "want",
  addedAt: item.addedAt ?? getToday(),
});

const normalizeRecurringExpense = (
  item: MoneyRecurringExpense
): MoneyRecurringExpense => ({
  ...item,
  /* Recurring storage repair:
     Older localStorage snapshots may have saved form values as strings or may
     not have had an explicit `active` field yet. Overview projections should
     still count those rows when the user already entered a day and amount.
     예전 저장값의 금액/활성 상태가 조금 느슨해도 반복 지출이 Overview에서
     누락되지 않도록 여기서 한 번 더 canonical shape로 맞춘다. */
  amount: Number.isFinite(Number(item.amount)) ? Number(item.amount) : 0,
  category: isMoneyCategory(item.category) ? item.category : "Other",
  subcategory: item.subcategory
    ? normalizeMoneyLabel(item.subcategory)
    : undefined,
  billingDay: Math.min(31, Math.max(1, Math.round(item.billingDay || 1))),
  active: item.active !== false,
  /* 주기 정보: 없으면 "매월 billingDay일" (예전 동작 그대로) */
  intervalCount: Math.min(365, Math.max(1, Math.round(Number(item.intervalCount) || 1))),
  intervalUnit:
    item.intervalUnit === "day" ||
    item.intervalUnit === "week" ||
    item.intervalUnit === "year"
      ? item.intervalUnit
      : "month",
  startDate:
    typeof item.startDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(item.startDate)
      ? item.startDate
      : undefined,
});

/* 저장된 카테고리 목록 정리. 없으면 기본 11개로 시작, "Other" 는 항상 맨 끝에 하나 있다. */
const normalizeCategories = (value: unknown): MoneyCategoryDefinition[] => {
  if (!Array.isArray(value) || value.length === 0) {
    return moneyCategories.map((category) => ({ ...category }));
  }
  const seen = new Set<string>();
  const list = value
    .filter((item): item is MoneyCategoryDefinition => Boolean(item) && isMoneyCategory(item.id))
    .filter((item) => (seen.has(item.id) ? false : (seen.add(item.id), true)))
    .map((item) => ({
      id: item.id,
      label: (item.label || item.id).trim(),
      color: typeof item.color === "string" && item.color ? item.color : "#D2D2CF",
      subcategories: Array.isArray(item.subcategories) ? item.subcategories : [],
      budget: Number.isFinite(Number(item.budget)) ? Math.max(0, Number(item.budget)) : 0,
    }));
  if (!list.some((item) => item.id === "Other")) {
    list.push({ ...moneyCategories[moneyCategories.length - 1], budget: 0 });
  }
  return [...list.filter((item) => item.id !== "Other"), ...list.filter((item) => item.id === "Other")];
};

/* 저장된 빠른 기록 템플릿 정리. 없으면 기본 템플릿(Coffee, Lunch …)으로 시작 */
const normalizeTemplates = (value: unknown): MoneyQuickTemplate[] => {
  if (!Array.isArray(value)) {
    return quickExpenseTemplates.map((template, index) => ({
      ...template,
      id: `money-template-default-${index}`,
    }));
  }
  return value
    .filter((item): item is MoneyQuickTemplate => Boolean(item) && typeof item.name === "string")
    .map((item) => ({
      id: item.id || createId("money-template"),
      label: (item.label || item.name).trim(),
      name: item.name,
      category: isMoneyCategory(item.category) ? item.category : "Other",
      subcategory: item.subcategory ?? "",
      store: item.store ?? "",
      expenseType: item.expenseType ?? "variable",
      amount: Number(item.amount) > 0 ? Number(item.amount) : undefined,
    }));
};

export const normalizeMoneyData = (value: MoneyStorageShape): MoneyData => {
  const legacy = value as LegacyMoneyData;
  const budget =
    typeof value.monthlyBudget === "number"
      ? value.monthlyBudget
      : typeof legacy.monthlyGoal === "number"
        ? legacy.monthlyGoal
        : defaultMoneyData.monthlyBudget;

  return {
    version: 2,
    monthlyBudget: budget,
    transactions: Array.isArray(value.transactions)
      ? normalizeTransactions(value.transactions)
      : defaultMoneyData.transactions,
    wishlist: Array.isArray(value.wishlist)
      ? value.wishlist.map(normalizeWishlistItem)
      : defaultMoneyData.wishlist,
    recurring: Array.isArray(value.recurring)
      ? value.recurring.map(normalizeRecurringExpense)
      : defaultMoneyData.recurring,
    categories: normalizeCategories((value as Partial<MoneyData>).categories),
    templates: normalizeTemplates((value as Partial<MoneyData>).templates),
    updatedAt: value.updatedAt ?? getIsoNow(),
  };
};

export const touchMoneyData = (data: MoneyData): MoneyData => ({
  ...data,
  updatedAt: getIsoNow(),
});

/* =========================================================
   4. Aggregation helpers
   Overview, donut chart, store bars, and filtered spending views all read from
   the same transaction list so Wishlist purchases update every summary at once.
========================================================= */

export const getTotalAmount = (transactions: MoneyTransaction[]) => {
  return transactions.reduce((sum, transaction) => sum + transaction.amount, 0);
};

export const getBudgetPercentage = (spent: number, budget: number) => {
  if (budget <= 0) return 0;
  return Math.min(100, Math.round((spent / budget) * 100));
};

export const getCategoryBreakdown = (
  transactions: MoneyTransaction[]
): MoneyBreakdownItem[] => {
  const total = getTotalAmount(transactions);

  /* 목록에 없는(삭제된) 카테고리 지출도 빠지지 않게 실제 거래의 id 도 합친다 */
  const ids = Array.from(
    new Set([
      ...activeMoneyCategories.map((category) => category.id),
      ...transactions.map((transaction) => transaction.category),
    ])
  );

  return ids
    .map((id) => getCategoryDefinition(id))
    .map((category) => {
      const amount = transactions
        .filter((transaction) => transaction.category === category.id)
        .reduce((sum, transaction) => sum + transaction.amount, 0);

      return {
        key: category.id,
        label: category.label,
        amount,
        percentage: total > 0 ? Math.round((amount / total) * 100) : 0,
        color: category.color,
      };
    })
    .filter((item) => item.amount > 0)
    .sort((a, b) => b.amount - a.amount);
};

export const getStoreBreakdown = (
  transactions: MoneyTransaction[]
): MoneyBreakdownItem[] => {
  const total = getTotalAmount(transactions);
  const storeMap = new Map<string, number>();

  transactions.forEach((transaction) => {
    const store = transaction.store?.trim() || "Other";
    storeMap.set(store, (storeMap.get(store) ?? 0) + transaction.amount);
  });

  return [...storeMap.entries()]
    .map(([store, amount]) => ({
      key: store,
      label: store,
      amount,
      percentage: total > 0 ? Math.round((amount / total) * 100) : 0,
    }))
    .sort((a, b) => b.amount - a.amount);
};

export const filterTransactionsByView = (
  transactions: MoneyTransaction[],
  view: MoneySpendingView
) => {
  if (view === "All") return transactions;
  if (view === "Food") return transactions.filter((item) => item.category === "Food");
  if (view === "Fixed") {
    return transactions.filter(
      (item) => item.category === "Fixed" || item.expenseType === "fixed"
    );
  }
  if (view === "Gift") return transactions.filter((item) => item.category === "Gift");
  if (view === "Purchases") {
    return transactions.filter((item) => item.expenseType === "one-time");
  }

  return transactions.filter((item) =>
    ["Fashion", "Beauty", "Living", "Digital", "Content", "Study"].includes(
      item.category
    )
  );
};

export const filterWishlistByView = (
  items: MoneyWishlistItem[],
  view: MoneyWishlistView
) => {
  if (view === "★★★★★") return items.filter((item) => item.need === 5);
  if (view === "Purchased") return items.filter((item) => item.status === "purchased");
  if (view === "Recent") {
    return [...items].sort((a, b) => b.addedAt.localeCompare(a.addedAt));
  }

  return items;
};

export const groupTransactionsByDate = (transactions: MoneyTransaction[]) => {
  const sorted = [...transactions].sort((a, b) => b.date.localeCompare(a.date));

  return sorted.reduce<Array<{ date: string; transactions: MoneyTransaction[] }>>(
    (groups, transaction) => {
      const current = groups[groups.length - 1];

      if (current?.date === transaction.date) {
        current.transactions.push(transaction);
        return groups;
      }

      groups.push({
        date: transaction.date,
        transactions: [transaction],
      });

      return groups;
    },
    []
  );
};

/* =========================================================
   5. Wishlist purchase bridge
   Purchasing a wishlist item must create exactly one transaction. The widget
   calls this only after checking whether the wishlist item already has a live
   transactionId, which is the duplicate-transaction guard.
========================================================= */

export const createTransactionFromWishlist = (
  item: MoneyWishlistItem,
  patch: {
    amount: number;
    date: string;
    store: string;
    category: MoneyCategory;
    subcategory?: string;
  }
): MoneyTransaction => {
  const now = getIsoNow();

  return {
    id: createId("money-transaction"),
    name: item.name,
    amount: patch.amount,
    date: patch.date,
    category: patch.category,
    subcategory: patch.subcategory
      ? normalizeMoneyLabel(patch.subcategory)
      : undefined,
    store: normalizeMoneyLabel(patch.store),
    channel: normalizeMoneyLabel(patch.store) === "Offline" ? "offline" : "online",
    expenseType: "one-time",
    hashtags: [],
    wishlistItemId: item.id,
    createdAt: now,
    updatedAt: now,
  };
};
