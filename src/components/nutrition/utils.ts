import { enqueueSyncOp, readCache, saveCache } from '../../lib/offlineDb';
import { getTodayIsoIst } from '../../lib/dateTimeFormat';

export type MealType = 'breakfast' | 'lunch' | 'evening_snacks' | 'dinner';
export type MealSource = 'mess' | 'outside' | 'home' | 'saved_meal';
export type SkipReason = 'busy' | 'not_hungry' | 'food_unavailable' | 'ate_earlier' | 'unwell' | 'other';
export type SourceLabel = 'verified' | 'recipe_estimate' | 'ai_estimate' | 'user_entered';
export type ConfidenceLevel = 'high' | 'medium' | 'low';

export interface NutritionProfile {
  userId: string;
  age: number | null;
  sex: 'female' | 'male' | 'other' | null;
  heightCm: string | null;
  targetWeightKg: string | null;
  dietaryPreference: string;
  activityLevel: string;
  exerciseFrequency: string;
  allergies: string[];
  intolerances: string[];
  restrictions: string[];
  goalPace: 'maintenance' | 'gentle' | 'steady';
  notes: string;
}

export interface NutritionalTarget {
  id: string;
  source: 'calculated' | 'user_entered';
  caloriesKcal: number | null;
  proteinG: string | null;
  carbsG: string | null;
  fatG: string | null;
  fibreG: string | null;
  waterMl: number | null;
  bmrEstimate: number | null;
  tdeeEstimate: number | null;
  rationale: string;
  effectiveFrom: string;
}

export interface ServingSize {
  id: string;
  foodItemId: string;
  unit: string;
  label: string;
  equivalentValue: string;
  equivalentUnit: 'g' | 'ml';
  isDefault: boolean;
}

export interface FoodNutrients {
  foodItemId: string;
  basisAmount: string;
  basisUnit: string;
  caloriesKcal: string;
  proteinG: string;
  carbsG: string;
  fatG: string;
  saturatedFatG: string | null;
  fibreG: string;
  sugarG: string | null;
  sodiumMg: string | null;
}

export interface FoodItemWithMeta {
  id: string;
  userId: string | null;
  name: string;
  category: string;
  isVegetarian: boolean;
  isGlobal: boolean;
  defaultServingSize: string;
  defaultServingUnit: string;
  defaultEquivalentValue: string;
  defaultEquivalentUnit: 'g' | 'ml';
  sourceLabel: SourceLabel;
  sourceCitation: string;
  confidence: ConfidenceLevel;
  notes: string;
  nutrients: FoodNutrients | null;
  servingSizes: ServingSize[];
}

export interface MessMenu {
  id: string;
  name: string;
  startDate: string;
  endDate: string | null;
  isRecurringWeekly: boolean;
  isActive: boolean;
  sourceImportId: string | null;
  notes: string;
}

export interface MessMenuItem {
  id: string;
  menuId: string;
  weekday: number;
  mealType: MealType;
  dishName: string;
  foodItemId: string | null;
  servingInfo: string;
  alternatives: string[];
  isAvailable: boolean;
  sortOrder: number;
}

export interface MealLogItem {
  id?: string;
  foodItemId?: string | null;
  itemName: string;
  quantity: number | string;
  unit: string;
  gramsOrMl?: number | string | null;
  caloriesKcal: number | string;
  proteinG: number | string;
  carbsG: number | string;
  fatG: number | string;
  fibreG: number | string;
  sugarG?: number | string | null;
  sodiumMg?: number | string | null;
  sourceLabel: SourceLabel | string;
  confidence: ConfidenceLevel | string;
}

export interface MealLog {
  id: string;
  date: string;
  mealType: MealType;
  source: MealSource;
  messMenuId: string | null;
  totalCaloriesKcal: string;
  totalProteinG: string;
  totalCarbsG: string;
  totalFatG: string;
  totalFibreG: string;
  loggedAt: string;
  notes: string;
  items: MealLogItem[];
}

export interface SkippedMeal {
  id: string;
  date: string;
  mealType: MealType;
  reason: SkipReason;
  notes: string;
}

export interface HydrationLog {
  id: string;
  date: string;
  amountMl: number;
  containerLabel: string;
  loggedAt: string;
  notes: string;
}

export interface SavedMeal {
  id: string;
  name: string;
  defaultMealType: MealType;
  items: MealLogItem[];
  totalCaloriesKcal: string;
  totalProteinG: string;
  totalCarbsG: string;
  totalFatG: string;
  totalFibreG: string;
  useCount: number;
}

export interface MealPlanItem {
  id: string;
  planId: string;
  mealType: MealType;
  itemName: string;
  quantity: string;
  unit: string;
  caloriesKcal: string;
  proteinG: string;
  carbsG: string;
  fatG: string;
  fibreG: string;
  sourceLabel: string;
  notes: string;
}

export interface MealPlan {
  id: string;
  date: string;
  menuId?: string | null;
  source?: string;
  notes: string;
  items: MealPlanItem[];
}

export interface NutritionBootstrap {
  date: string;
  profile: NutritionProfile | null;
  target: NutritionalTarget | null;
  latestWeightKg: number | null;
  messMenus: MessMenu[];
  messMenuItems: MessMenuItem[];
  activeMenuId: string | null;
  activeMenuTodayItems: MessMenuItem[];
  mealLogs: MealLog[];
  skippedMeals: SkippedMeal[];
  hydrationLogs: HydrationLog[];
  savedMeals: SavedMeal[];
  todayPlan: MealPlan | null;
  foods: FoodItemWithMeta[];
}

export const MEAL_META: Array<{ key: MealType; label: string; hint: string }> = [
  { key: 'breakfast', label: 'Breakfast', hint: 'Morning meal' },
  { key: 'lunch', label: 'Lunch', hint: 'Midday meal' },
  { key: 'evening_snacks', label: 'Evening snacks', hint: 'Afternoon / evening bite' },
  { key: 'dinner', label: 'Dinner', hint: 'Evening meal' },
];

export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export const SKIP_REASONS: Array<{ key: SkipReason; label: string }> = [
  { key: 'busy', label: 'Busy schedule' },
  { key: 'not_hungry', label: 'Not hungry' },
  { key: 'food_unavailable', label: 'Food unavailable' },
  { key: 'ate_earlier', label: 'Ate earlier' },
  { key: 'unwell', label: 'Feeling unwell' },
  { key: 'other', label: 'Other' },
];

export const SOURCE_LABELS: Record<string, { label: string; className: string }> = {
  verified: {
    label: 'Verified ref',
    className: 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300',
  },
  recipe_estimate: {
    label: 'Recipe est.',
    className: 'border-stone-200 bg-stone-100 text-stone-700 dark:border-stone-700 dark:bg-stone-800 dark:text-stone-300',
  },
  ai_estimate: {
    label: 'AI est.',
    className: 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300',
  },
  user_entered: {
    label: 'Your entry',
    className: 'border-brand/30 bg-brand/10 text-brand',
  },
};

export function mealLabel(type: string): string {
  return MEAL_META.find((m) => m.key === type)?.label ?? type;
}

export function skipReasonLabel(reason: string): string {
  return SKIP_REASONS.find((r) => r.key === reason)?.label ?? reason;
}

export function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

export function todayIso(): string {
  return getTodayIsoIst();
}

export function makeClientId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().slice(0, 12)}`;
}

/**
 * Scale a food's nutrients using exact unit conversions (serving_sizes) or direct g/ml.
 */
export function scaleNutrients(
  food: FoodItemWithMeta,
  quantity: number,
  unit: string,
): {
  gramsOrMl: number;
  caloriesKcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fibreG: number;
  sugarG: number | null;
  sodiumMg: number | null;
} {
  const qty = Number.isFinite(quantity) && quantity > 0 ? quantity : 1;
  const nut = food.nutrients;
  if (!nut) {
    return { gramsOrMl: 0, caloriesKcal: 0, proteinG: 0, carbsG: 0, fatG: 0, fibreG: 0, sugarG: null, sodiumMg: null };
  }
  const basisAmt = Math.max(1, Number(nut.basisAmount) || 100);
  let gramsOrMl = qty * (Number(food.defaultEquivalentValue) || basisAmt);

  const uLower = unit.trim().toLowerCase();
  if (uLower === 'g' || uLower === 'ml') {
    gramsOrMl = qty;
  } else {
    const match = food.servingSizes.find((s) => s.unit.toLowerCase() === uLower);
    if (match) {
      gramsOrMl = qty * (Number(match.equivalentValue) || basisAmt);
    }
  }

  const ratio = gramsOrMl / basisAmt;
  return {
    gramsOrMl: round1(gramsOrMl),
    caloriesKcal: round1((Number(nut.caloriesKcal) || 0) * ratio),
    proteinG: round1((Number(nut.proteinG) || 0) * ratio),
    carbsG: round1((Number(nut.carbsG) || 0) * ratio),
    fatG: round1((Number(nut.fatG) || 0) * ratio),
    fibreG: round1((Number(nut.fibreG) || 0) * ratio),
    sugarG: nut.sugarG !== null ? round1((Number(nut.sugarG) || 0) * ratio) : null,
    sodiumMg: nut.sodiumMg !== null ? round1((Number(nut.sodiumMg) || 0) * ratio) : null,
  };
}

/**
 * Simple case-insensitive fuzzy match to link a mess menu dish name to a food catalog entry.
 */
export function matchDishToFood(dishName: string, foods: FoodItemWithMeta[], foodItemId?: string | null): FoodItemWithMeta | null {
  if (foodItemId) {
    const exact = foods.find((f) => f.id === foodItemId);
    if (exact) return exact;
  }
  const clean = dishName.toLowerCase().trim();
  if (!clean) return null;
  const exactName = foods.find((f) => f.name.toLowerCase() === clean);
  if (exactName) return exactName;
  const includesMatch = foods.find((f) => {
    const fn = f.name.toLowerCase();
    return fn.includes(clean) || clean.includes(fn.split('(')[0].trim());
  });
  return includesMatch ?? null;
}

const NUTRITION_CACHE_KEY = 'lifeos_nutrition_bootstrap';

export async function cacheNutritionSnapshot(data: NutritionBootstrap): Promise<void> {
  await saveCache(NUTRITION_CACHE_KEY, data);
}

export async function readNutritionSnapshot(): Promise<NutritionBootstrap | null> {
  return readCache<NutritionBootstrap>(NUTRITION_CACHE_KEY);
}

export async function queueOfflineMealLog(payload: Record<string, unknown>, id: string): Promise<void> {
  await enqueueSyncOp({
    opId: makeClientId('op'),
    entityType: 'meal_log',
    entityId: id,
    method: 'UPSERT',
    payload,
    clientUpdatedAt: new Date().toISOString(),
  });
}

export async function queueOfflineSkippedMeal(payload: Record<string, unknown>, id: string): Promise<void> {
  await enqueueSyncOp({
    opId: makeClientId('op'),
    entityType: 'skipped_meal',
    entityId: id,
    method: 'UPSERT',
    payload,
    clientUpdatedAt: new Date().toISOString(),
  });
}

export async function queueOfflineHydration(payload: Record<string, unknown>, id: string): Promise<void> {
  await enqueueSyncOp({
    opId: makeClientId('op'),
    entityType: 'hydration_log',
    entityId: id,
    method: 'UPSERT',
    payload,
    clientUpdatedAt: new Date().toISOString(),
  });
}
