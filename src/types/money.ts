/**
 * ============================================================
 * [Domain Types] Money / Personal Finance
 * ============================================================
 *
 * Consumer: src/components/widgets/MoneyWidget.tsx 및 moneyUtils
 * Source of Truth: MoneyWidget의 useLocalStorage state
 * Persistence: glassday.money (Transaction/Wishlist/Recurring 한 snapshot)
 *
 * Figma Mapping:
 * - MoneyTransaction = Spending Row
 * - MoneyWishlistItem = Wishlist Card + Detail Window
 * - MoneyRecurringExpense = Recurring Row
 * - MoneySection/View union = Segmented Control 및 Filter Chip Variant
 * - MoneyBreakdownItem = Donut Legend / Store Bar row의 view model
 *
 * Wishlist Purchased action은 transactionId/wishlistItemId로 두 record를 연결한다.
 * ============================================================
 */

export type MoneyCategory =
  | "Food"
  | "Fashion"
  | "Beauty"
  | "Living"
  | "Digital"
  | "Transport"
  | "Fixed"
  | "Study"
  | "Content"
  | "Gift"
  | "Other";

export type MoneyChannel = "online" | "offline";

export type MoneyExpenseType = "fixed" | "variable" | "one-time";

export type MoneyWishlistStatus =
  | "want"
  | "considering"
  | "purchased"
  | "dropped";

export type MoneySection = "overview" | "spending" | "wishlist" | "recurring";

export type MoneySpendingView =
  | "All"
  | "Purchases"
  | "Food"
  | "Fixed"
  | "Shopping"
  | "Gift";

export type MoneyWishlistView = "All" | "★★★★★" | "Recent" | "Purchased";

export type MoneyTransaction = {
  /** Spending list, chart 합계, Wishlist purchase 연결의 record id. */
  id: string;
  name: string;
  amount: number;
  date: string;
  category: MoneyCategory;
  subcategory?: string;
  store?: string;
  channel?: MoneyChannel;
  expenseType: MoneyExpenseType;
  note?: string;
  /** User-defined spending tags. Stored without # for stable filtering. */
  hashtags?: string[];
  wishlistItemId?: string;
  createdAt: string;
  updatedAt: string;
};

export type MoneyWishlistItem = {
  id: string;
  name: string;
  reason: string;
  need: number;
  expectedPrice?: number;
  category?: MoneyCategory;
  subcategory?: string;
  store?: string;
  url?: string;
  images: string[];
  status: MoneyWishlistStatus;
  addedAt: string;
  purchasedAt?: string;
  purchasedPrice?: number;
  /** 구매 완료 시 자동 생성된 MoneyTransaction과 연결한다. */
  transactionId?: string;
};

/** 반복 주기 단위: 일 / 주 / 월 / 년 */
export type MoneyRecurringUnit = "day" | "week" | "month" | "year";

export type MoneyRecurringExpense = {
  id: string;
  name: string;
  amount: number;
  category: MoneyCategory;
  subcategory?: string;
  /** 월/년 주기에서 결제되는 날짜(1~31). 달이 짧으면 그 달 마지막 날로 당겨진다. */
  billingDay: number;
  active: boolean;
  /** 첫 결제일 (YYYY-MM-DD). 이 날부터 주기를 센다. 예전 데이터엔 없을 수 있다. */
  startDate?: string;
  /** 몇 단위마다 나가는지 (예: 2 + "week" = 2주마다). 기본 1 */
  intervalCount?: number;
  /** 주기 단위. 기본 "month" (예전 데이터 = 매월 billingDay 일) */
  intervalUnit?: MoneyRecurringUnit;
};

export type MoneyData = {
  version: 2;
  monthlyBudget: number;
  transactions: MoneyTransaction[];
  wishlist: MoneyWishlistItem[];
  recurring: MoneyRecurringExpense[];
  updatedAt: string;
};

export type LegacyMoneyData = {
  monthlyCurrent?: number;
  monthlyGoal?: number;
  assetCurrent?: number;
  assetGoal?: number;
};

export type MoneyStorageShape = Partial<MoneyData> & LegacyMoneyData;

export type MoneyCategoryDefinition = {
  id: MoneyCategory;
  label: string;
  color: string;
  subcategories: string[];
};

export type MoneyBreakdownItem = {
  key: string;
  label: string;
  amount: number;
  percentage: number;
  color?: string;
};
