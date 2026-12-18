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

/** 기본 제공 카테고리 id. 앱을 처음 열면 이 목록으로 시작한다. */
export type MoneyBuiltInCategory =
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

/**
 * 카테고리 id. 기본 카테고리 외에 사용자가 직접 만든 카테고리 id(문자열)도 허용한다.
 * `(string & {})` 는 자동완성에 기본 id 를 계속 보여주기 위한 TypeScript 관용구.
 * 실제 목록은 MoneyData.categories (Budget 탭 > Manage categories 에서 편집).
 */
export type MoneyCategory = MoneyBuiltInCategory | (string & {});

export type MoneyChannel = "online" | "offline";

export type MoneyExpenseType = "fixed" | "variable" | "one-time";

export type MoneyWishlistStatus =
  | "want"
  | "considering"
  | "purchased"
  | "dropped";

/** 위쪽 세그먼트 탭 5개. "budget" = 카테고리별 예산 + 카테고리 관리 */
export type MoneySection = "overview" | "spending" | "budget" | "wishlist" | "recurring";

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
  /** 사용자가 편집하는 카테고리 목록 (이름·색·예산). 예전 데이터엔 없어서 기본 목록으로 채운다. */
  categories: MoneyCategoryDefinition[];
  /** 빠른 기록 칩 목록. 예전 데이터엔 없어서 기본 템플릿으로 채운다. */
  templates: MoneyQuickTemplate[];
  updatedAt: string;
};

export type LegacyMoneyData = {
  monthlyCurrent?: number;
  monthlyGoal?: number;
  assetCurrent?: number;
  assetGoal?: number;
};

export type MoneyStorageShape = Partial<MoneyData> & LegacyMoneyData;

/** [Figma] Category — Budget 탭의 카테고리 행 하나 / 도넛 조각 하나 */
export type MoneyCategoryDefinition = {
  id: MoneyCategory;
  label: string;
  color: string;
  subcategories: string[];
  /** 이 카테고리의 월 예산 (원). 0 또는 없음 = 예산 미설정 */
  budget?: number;
};

/** [Figma] Quick Template Chip — 자주 쓰는 지출을 한 번에 채우는 저장값 */
export type MoneyQuickTemplate = {
  id: string;
  label: string;
  name: string;
  category: MoneyCategory;
  subcategory: string;
  store: string;
  expenseType: MoneyExpenseType;
  /** 저장해둔 기본 금액. 있으면 칩을 누르는 즉시 기록된다(원탭 기록). */
  amount?: number;
};

export type MoneyBreakdownItem = {
  key: string;
  label: string;
  amount: number;
  percentage: number;
  color?: string;
};
