import { eq } from 'drizzle-orm';
import { db } from './index.ts';
import { foodItems, foodNutrients, servingSizes } from './schema.ts';

interface SeedFoodDef {
  id: string;
  name: string;
  category: string;
  isVegetarian: boolean;
  defaultServingSize: number;
  defaultServingUnit: string;
  defaultEquivalentValue: number;
  defaultEquivalentUnit: 'g' | 'ml';
  sourceLabel: 'verified' | 'recipe_estimate';
  sourceCitation: string;
  confidence: 'high' | 'medium';
  basisAmount: number;
  basisUnit: 'g' | 'ml';
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  saturatedFat?: number;
  fibre: number;
  sugar?: number;
  sodium?: number;
  servings: Array<{ unit: string; label: string; equivalentValue: number; equivalentUnit: 'g' | 'ml'; isDefault?: boolean }>;
}

/**
 * Curated Indian hostel & everyday food reference items.
 * Values are per 100 g or 100 ml based on standard IFCT 2017 composition tables
 * and typical home/hostel recipe estimates — clearly labeled as verified or recipe_estimate.
 */
const SEED_FOODS: SeedFoodDef[] = [
  {
    id: 'fd_chapati',
    name: 'Whole wheat chapati / roti',
    category: 'grain',
    isVegetarian: true,
    defaultServingSize: 1,
    defaultServingUnit: 'piece',
    defaultEquivalentValue: 35,
    defaultEquivalentUnit: 'g',
    sourceLabel: 'recipe_estimate',
    sourceCitation: 'IFCT wheat flour basis (typical 35 g roti, lightly cooked)',
    confidence: 'high',
    basisAmount: 100,
    basisUnit: 'g',
    calories: 297,
    protein: 9.8,
    carbs: 57,
    fat: 3.3,
    saturatedFat: 0.7,
    fibre: 7.5,
    sodium: 10,
    servings: [
      { unit: 'piece', label: '1 medium chapati (35 g)', equivalentValue: 35, equivalentUnit: 'g', isDefault: true },
      { unit: 'piece', label: '1 large chapati (50 g)', equivalentValue: 50, equivalentUnit: 'g' },
      { unit: 'g', label: 'Grams', equivalentValue: 1, equivalentUnit: 'g' },
    ],
  },
  {
    id: 'fd_paratha_plain',
    name: 'Plain wheat paratha',
    category: 'grain',
    isVegetarian: true,
    defaultServingSize: 1,
    defaultServingUnit: 'piece',
    defaultEquivalentValue: 65,
    defaultEquivalentUnit: 'g',
    sourceLabel: 'recipe_estimate',
    sourceCitation: 'Standard Indian recipe estimate (with ~1 tsp oil/ghee)',
    confidence: 'medium',
    basisAmount: 100,
    basisUnit: 'g',
    calories: 326,
    protein: 7.4,
    carbs: 48,
    fat: 11.4,
    saturatedFat: 3.5,
    fibre: 5.2,
    sodium: 210,
    servings: [
      { unit: 'piece', label: '1 medium paratha (65 g)', equivalentValue: 65, equivalentUnit: 'g', isDefault: true },
      { unit: 'g', label: 'Grams', equivalentValue: 1, equivalentUnit: 'g' },
    ],
  },
  {
    id: 'fd_rice_cooked',
    name: 'Steamed white rice',
    category: 'grain',
    isVegetarian: true,
    defaultServingSize: 1,
    defaultServingUnit: 'bowl',
    defaultEquivalentValue: 150,
    defaultEquivalentUnit: 'g',
    sourceLabel: 'verified',
    sourceCitation: 'IFCT 2017 / USDA cooked white rice reference',
    confidence: 'high',
    basisAmount: 100,
    basisUnit: 'g',
    calories: 130,
    protein: 2.7,
    carbs: 28.2,
    fat: 0.3,
    saturatedFat: 0.1,
    fibre: 0.4,
    sodium: 2,
    servings: [
      { unit: 'bowl', label: '1 medium bowl (150 g)', equivalentValue: 150, equivalentUnit: 'g', isDefault: true },
      { unit: 'cup', label: '1 cup cooked (160 g)', equivalentValue: 160, equivalentUnit: 'g' },
      { unit: 'plate', label: '1 mess plate (240 g)', equivalentValue: 240, equivalentUnit: 'g' },
      { unit: 'g', label: 'Grams', equivalentValue: 1, equivalentUnit: 'g' },
    ],
  },
  {
    id: 'fd_poha',
    name: 'Vegetable poha',
    category: 'breakfast',
    isVegetarian: true,
    defaultServingSize: 1,
    defaultServingUnit: 'bowl',
    defaultEquivalentValue: 180,
    defaultEquivalentUnit: 'g',
    sourceLabel: 'recipe_estimate',
    sourceCitation: 'Standard Indian flattened rice recipe with onion, peas & peanuts',
    confidence: 'medium',
    basisAmount: 100,
    basisUnit: 'g',
    calories: 158,
    protein: 3.1,
    carbs: 26,
    fat: 4.5,
    fibre: 2.6,
    sodium: 290,
    servings: [
      { unit: 'bowl', label: '1 medium bowl (180 g)', equivalentValue: 180, equivalentUnit: 'g', isDefault: true },
      { unit: 'plate', label: '1 plate (220 g)', equivalentValue: 220, equivalentUnit: 'g' },
      { unit: 'g', label: 'Grams', equivalentValue: 1, equivalentUnit: 'g' },
    ],
  },
  {
    id: 'fd_idli',
    name: 'Steamed idli',
    category: 'breakfast',
    isVegetarian: true,
    defaultServingSize: 1,
    defaultServingUnit: 'piece',
    defaultEquivalentValue: 45,
    defaultEquivalentUnit: 'g',
    sourceLabel: 'recipe_estimate',
    sourceCitation: 'IFCT fermented rice-urad dal batter estimate',
    confidence: 'high',
    basisAmount: 100,
    basisUnit: 'g',
    calories: 146,
    protein: 4.2,
    carbs: 29.8,
    fat: 0.7,
    fibre: 1.8,
    sodium: 190,
    servings: [
      { unit: 'piece', label: '1 medium idli (45 g)', equivalentValue: 45, equivalentUnit: 'g', isDefault: true },
      { unit: 'g', label: 'Grams', equivalentValue: 1, equivalentUnit: 'g' },
    ],
  },
  {
    id: 'fd_dosa_plain',
    name: 'Plain dosa',
    category: 'breakfast',
    isVegetarian: true,
    defaultServingSize: 1,
    defaultServingUnit: 'piece',
    defaultEquivalentValue: 80,
    defaultEquivalentUnit: 'g',
    sourceLabel: 'recipe_estimate',
    sourceCitation: 'Standard fermented rice-urad crepe with light oil',
    confidence: 'medium',
    basisAmount: 100,
    basisUnit: 'g',
    calories: 205,
    protein: 4.6,
    carbs: 34,
    fat: 5.5,
    fibre: 1.9,
    sodium: 280,
    servings: [
      { unit: 'piece', label: '1 medium dosa (80 g)', equivalentValue: 80, equivalentUnit: 'g', isDefault: true },
      { unit: 'g', label: 'Grams', equivalentValue: 1, equivalentUnit: 'g' },
    ],
  },
  {
    id: 'fd_upma',
    name: 'Rava upma',
    category: 'breakfast',
    isVegetarian: true,
    defaultServingSize: 1,
    defaultServingUnit: 'bowl',
    defaultEquivalentValue: 180,
    defaultEquivalentUnit: 'g',
    sourceLabel: 'recipe_estimate',
    sourceCitation: 'Semolina cooked with vegetables and tempering',
    confidence: 'medium',
    basisAmount: 100,
    basisUnit: 'g',
    calories: 142,
    protein: 3.4,
    carbs: 22.8,
    fat: 4.1,
    fibre: 2.1,
    sodium: 265,
    servings: [
      { unit: 'bowl', label: '1 medium bowl (180 g)', equivalentValue: 180, equivalentUnit: 'g', isDefault: true },
      { unit: 'g', label: 'Grams', equivalentValue: 1, equivalentUnit: 'g' },
    ],
  },
  {
    id: 'fd_dal_tadka',
    name: 'Dal tadka (yellow toor/moong)',
    category: 'dal',
    isVegetarian: true,
    defaultServingSize: 1,
    defaultServingUnit: 'bowl',
    defaultEquivalentValue: 150,
    defaultEquivalentUnit: 'g',
    sourceLabel: 'recipe_estimate',
    sourceCitation: 'Typical hostel cooked yellow dal with light tadka',
    confidence: 'medium',
    basisAmount: 100,
    basisUnit: 'g',
    calories: 108,
    protein: 5.6,
    carbs: 13.8,
    fat: 3.2,
    fibre: 3.8,
    sodium: 290,
    servings: [
      { unit: 'bowl', label: '1 medium katori (150 g)', equivalentValue: 150, equivalentUnit: 'g', isDefault: true },
      { unit: 'cup', label: '1 large bowl (220 g)', equivalentValue: 220, equivalentUnit: 'g' },
      { unit: 'g', label: 'Grams', equivalentValue: 1, equivalentUnit: 'g' },
    ],
  },
  {
    id: 'fd_rajma',
    name: 'Rajma curry (kidney beans)',
    category: 'dal',
    isVegetarian: true,
    defaultServingSize: 1,
    defaultServingUnit: 'bowl',
    defaultEquivalentValue: 160,
    defaultEquivalentUnit: 'g',
    sourceLabel: 'recipe_estimate',
    sourceCitation: 'Cooked kidney bean gravy (home/hostel preparation)',
    confidence: 'medium',
    basisAmount: 100,
    basisUnit: 'g',
    calories: 118,
    protein: 5.4,
    carbs: 16.5,
    fat: 3.3,
    fibre: 5.1,
    sodium: 310,
    servings: [
      { unit: 'bowl', label: '1 medium katori (160 g)', equivalentValue: 160, equivalentUnit: 'g', isDefault: true },
      { unit: 'g', label: 'Grams', equivalentValue: 1, equivalentUnit: 'g' },
    ],
  },
  {
    id: 'fd_chana_masala',
    name: 'Chana masala / chole',
    category: 'dal',
    isVegetarian: true,
    defaultServingSize: 1,
    defaultServingUnit: 'bowl',
    defaultEquivalentValue: 160,
    defaultEquivalentUnit: 'g',
    sourceLabel: 'recipe_estimate',
    sourceCitation: 'Cooked chickpea curry (moderate oil)',
    confidence: 'medium',
    basisAmount: 100,
    basisUnit: 'g',
    calories: 138,
    protein: 5.9,
    carbs: 19.2,
    fat: 4.3,
    fibre: 5.4,
    sodium: 320,
    servings: [
      { unit: 'bowl', label: '1 medium katori (160 g)', equivalentValue: 160, equivalentUnit: 'g', isDefault: true },
      { unit: 'g', label: 'Grams', equivalentValue: 1, equivalentUnit: 'g' },
    ],
  },
  {
    id: 'fd_sambar',
    name: 'Sambar',
    category: 'dal',
    isVegetarian: true,
    defaultServingSize: 1,
    defaultServingUnit: 'bowl',
    defaultEquivalentValue: 150,
    defaultEquivalentUnit: 'g',
    sourceLabel: 'recipe_estimate',
    sourceCitation: 'South Indian lentil & vegetable stew',
    confidence: 'medium',
    basisAmount: 100,
    basisUnit: 'g',
    calories: 65,
    protein: 2.9,
    carbs: 9.8,
    fat: 1.5,
    fibre: 2.6,
    sodium: 270,
    servings: [
      { unit: 'bowl', label: '1 medium katori (150 g)', equivalentValue: 150, equivalentUnit: 'g', isDefault: true },
      { unit: 'g', label: 'Grams', equivalentValue: 1, equivalentUnit: 'g' },
    ],
  },
  {
    id: 'fd_veg_sabzi',
    name: 'Mixed vegetable sabzi',
    category: 'sabzi',
    isVegetarian: true,
    defaultServingSize: 1,
    defaultServingUnit: 'bowl',
    defaultEquivalentValue: 140,
    defaultEquivalentUnit: 'g',
    sourceLabel: 'recipe_estimate',
    sourceCitation: 'Seasonal vegetables sautéed with moderate oil',
    confidence: 'medium',
    basisAmount: 100,
    basisUnit: 'g',
    calories: 92,
    protein: 2.4,
    carbs: 9.6,
    fat: 4.8,
    fibre: 3.3,
    sodium: 280,
    servings: [
      { unit: 'bowl', label: '1 medium katori (140 g)', equivalentValue: 140, equivalentUnit: 'g', isDefault: true },
      { unit: 'serving', label: '1 mess serving (120 g)', equivalentValue: 120, equivalentUnit: 'g' },
      { unit: 'g', label: 'Grams', equivalentValue: 1, equivalentUnit: 'g' },
    ],
  },
  {
    id: 'fd_paneer_curry',
    name: 'Paneer bhurji / matar paneer',
    category: 'protein',
    isVegetarian: true,
    defaultServingSize: 1,
    defaultServingUnit: 'bowl',
    defaultEquivalentValue: 150,
    defaultEquivalentUnit: 'g',
    sourceLabel: 'recipe_estimate',
    sourceCitation: 'Indian cottage cheese cooked in onion-tomato masala',
    confidence: 'medium',
    basisAmount: 100,
    basisUnit: 'g',
    calories: 196,
    protein: 11.2,
    carbs: 6.4,
    fat: 14.1,
    saturatedFat: 7.5,
    fibre: 1.8,
    sodium: 340,
    servings: [
      { unit: 'bowl', label: '1 medium katori (150 g)', equivalentValue: 150, equivalentUnit: 'g', isDefault: true },
      { unit: 'g', label: 'Grams', equivalentValue: 1, equivalentUnit: 'g' },
    ],
  },
  {
    id: 'fd_curd',
    name: 'Plain curd / dahi (toned milk)',
    category: 'dairy',
    isVegetarian: true,
    defaultServingSize: 1,
    defaultServingUnit: 'bowl',
    defaultEquivalentValue: 100,
    defaultEquivalentUnit: 'g',
    sourceLabel: 'verified',
    sourceCitation: 'IFCT 2017 cow/toned milk curd reference',
    confidence: 'high',
    basisAmount: 100,
    basisUnit: 'g',
    calories: 60,
    protein: 3.5,
    carbs: 4.7,
    fat: 3.1,
    saturatedFat: 2.0,
    fibre: 0,
    sugar: 4.7,
    sodium: 42,
    servings: [
      { unit: 'bowl', label: '1 small katori (100 g)', equivalentValue: 100, equivalentUnit: 'g', isDefault: true },
      { unit: 'cup', label: '1 cup (200 g)', equivalentValue: 200, equivalentUnit: 'g' },
      { unit: 'g', label: 'Grams', equivalentValue: 1, equivalentUnit: 'g' },
    ],
  },
  {
    id: 'fd_milk_toned',
    name: 'Toned milk',
    category: 'dairy',
    isVegetarian: true,
    defaultServingSize: 1,
    defaultServingUnit: 'glass',
    defaultEquivalentValue: 200,
    defaultEquivalentUnit: 'ml',
    sourceLabel: 'verified',
    sourceCitation: 'FSSAI / IFCT standard toned milk (3% fat)',
    confidence: 'high',
    basisAmount: 100,
    basisUnit: 'ml',
    calories: 59,
    protein: 3.1,
    carbs: 4.8,
    fat: 3.0,
    saturatedFat: 1.9,
    fibre: 0,
    sugar: 4.8,
    sodium: 44,
    servings: [
      { unit: 'glass', label: '1 glass (200 ml)', equivalentValue: 200, equivalentUnit: 'ml', isDefault: true },
      { unit: 'cup', label: '1 cup (150 ml)', equivalentValue: 150, equivalentUnit: 'ml' },
      { unit: 'ml', label: 'Millilitres', equivalentValue: 1, equivalentUnit: 'ml' },
    ],
  },
  {
    id: 'fd_egg_boiled',
    name: 'Boiled egg',
    category: 'protein',
    isVegetarian: false,
    defaultServingSize: 1,
    defaultServingUnit: 'piece',
    defaultEquivalentValue: 50,
    defaultEquivalentUnit: 'g',
    sourceLabel: 'verified',
    sourceCitation: 'IFCT 2017 / USDA whole boiled egg',
    confidence: 'high',
    basisAmount: 100,
    basisUnit: 'g',
    calories: 155,
    protein: 12.6,
    carbs: 1.1,
    fat: 10.6,
    saturatedFat: 3.3,
    fibre: 0,
    sodium: 124,
    servings: [
      { unit: 'piece', label: '1 large egg (50 g)', equivalentValue: 50, equivalentUnit: 'g', isDefault: true },
      { unit: 'g', label: 'Grams', equivalentValue: 1, equivalentUnit: 'g' },
    ],
  },
  {
    id: 'fd_chicken_curry',
    name: 'Home-style chicken curry',
    category: 'protein',
    isVegetarian: false,
    defaultServingSize: 1,
    defaultServingUnit: 'bowl',
    defaultEquivalentValue: 180,
    defaultEquivalentUnit: 'g',
    sourceLabel: 'recipe_estimate',
    sourceCitation: 'Bone-in/boneless chicken simmered in onion-tomato gravy',
    confidence: 'medium',
    basisAmount: 100,
    basisUnit: 'g',
    calories: 162,
    protein: 14.8,
    carbs: 5.2,
    fat: 9.1,
    fibre: 1.2,
    sodium: 340,
    servings: [
      { unit: 'bowl', label: '1 medium bowl (180 g)', equivalentValue: 180, equivalentUnit: 'g', isDefault: true },
      { unit: 'g', label: 'Grams', equivalentValue: 1, equivalentUnit: 'g' },
    ],
  },
  {
    id: 'fd_banana',
    name: 'Banana (ripe)',
    category: 'fruit',
    isVegetarian: true,
    defaultServingSize: 1,
    defaultServingUnit: 'piece',
    defaultEquivalentValue: 100,
    defaultEquivalentUnit: 'g',
    sourceLabel: 'verified',
    sourceCitation: 'IFCT 2017 ripe banana reference',
    confidence: 'high',
    basisAmount: 100,
    basisUnit: 'g',
    calories: 110,
    protein: 1.2,
    carbs: 24.9,
    fat: 0.3,
    fibre: 2.6,
    sugar: 14.5,
    sodium: 1,
    servings: [
      { unit: 'piece', label: '1 medium banana (100 g)', equivalentValue: 100, equivalentUnit: 'g', isDefault: true },
      { unit: 'g', label: 'Grams', equivalentValue: 1, equivalentUnit: 'g' },
    ],
  },
  {
    id: 'fd_apple',
    name: 'Apple (with peel)',
    category: 'fruit',
    isVegetarian: true,
    defaultServingSize: 1,
    defaultServingUnit: 'piece',
    defaultEquivalentValue: 150,
    defaultEquivalentUnit: 'g',
    sourceLabel: 'verified',
    sourceCitation: 'IFCT / USDA fresh apple reference',
    confidence: 'high',
    basisAmount: 100,
    basisUnit: 'g',
    calories: 52,
    protein: 0.3,
    carbs: 13.8,
    fat: 0.2,
    fibre: 2.4,
    sugar: 10.4,
    sodium: 1,
    servings: [
      { unit: 'piece', label: '1 medium apple (150 g)', equivalentValue: 150, equivalentUnit: 'g', isDefault: true },
      { unit: 'g', label: 'Grams', equivalentValue: 1, equivalentUnit: 'g' },
    ],
  },
  {
    id: 'fd_roasted_chana',
    name: 'Roasted chana (snacks)',
    category: 'snack',
    isVegetarian: true,
    defaultServingSize: 1,
    defaultServingUnit: 'cup',
    defaultEquivalentValue: 30,
    defaultEquivalentUnit: 'g',
    sourceLabel: 'verified',
    sourceCitation: 'IFCT roasted Bengal gram reference',
    confidence: 'high',
    basisAmount: 100,
    basisUnit: 'g',
    calories: 369,
    protein: 19.3,
    carbs: 58.1,
    fat: 5.4,
    fibre: 12.2,
    sodium: 30,
    servings: [
      { unit: 'cup', label: '1 handful / small cup (30 g)', equivalentValue: 30, equivalentUnit: 'g', isDefault: true },
      { unit: 'tbsp', label: '1 tablespoon (10 g)', equivalentValue: 10, equivalentUnit: 'g' },
      { unit: 'g', label: 'Grams', equivalentValue: 1, equivalentUnit: 'g' },
    ],
  },
  {
    id: 'fd_sprouts_salad',
    name: 'Moong sprouts salad',
    category: 'snack',
    isVegetarian: true,
    defaultServingSize: 1,
    defaultServingUnit: 'bowl',
    defaultEquivalentValue: 100,
    defaultEquivalentUnit: 'g',
    sourceLabel: 'recipe_estimate',
    sourceCitation: 'Steamed/raw green moong sprouts with onion, tomato & lemon',
    confidence: 'high',
    basisAmount: 100,
    basisUnit: 'g',
    calories: 78,
    protein: 6.1,
    carbs: 13.0,
    fat: 0.4,
    fibre: 4.5,
    sodium: 45,
    servings: [
      { unit: 'bowl', label: '1 medium bowl (100 g)', equivalentValue: 100, equivalentUnit: 'g', isDefault: true },
      { unit: 'g', label: 'Grams', equivalentValue: 1, equivalentUnit: 'g' },
    ],
  },
  {
    id: 'fd_tea_milk',
    name: 'Masala chai (milk & sugar)',
    category: 'beverage',
    isVegetarian: true,
    defaultServingSize: 1,
    defaultServingUnit: 'cup',
    defaultEquivalentValue: 150,
    defaultEquivalentUnit: 'ml',
    sourceLabel: 'recipe_estimate',
    sourceCitation: 'Typical hostel milk tea with ~1.5 tsp sugar',
    confidence: 'medium',
    basisAmount: 100,
    basisUnit: 'ml',
    calories: 52,
    protein: 1.6,
    carbs: 7.4,
    fat: 1.7,
    fibre: 0,
    sugar: 6.8,
    sodium: 25,
    servings: [
      { unit: 'cup', label: '1 cup (150 ml)', equivalentValue: 150, equivalentUnit: 'ml', isDefault: true },
      { unit: 'ml', label: 'Millilitres', equivalentValue: 1, equivalentUnit: 'ml' },
    ],
  },
  {
    id: 'fd_cold_coffee',
    name: 'Cold coffee (café style)',
    category: 'beverage',
    isVegetarian: true,
    defaultServingSize: 1,
    defaultServingUnit: 'glass',
    defaultEquivalentValue: 250,
    defaultEquivalentUnit: 'ml',
    sourceLabel: 'recipe_estimate',
    sourceCitation: 'Milk, coffee & sugar café/canteen estimate',
    confidence: 'medium',
    basisAmount: 100,
    basisUnit: 'ml',
    calories: 88,
    protein: 2.6,
    carbs: 12.8,
    fat: 2.9,
    fibre: 0,
    sugar: 11.5,
    sodium: 42,
    servings: [
      { unit: 'glass', label: '1 tall glass (250 ml)', equivalentValue: 250, equivalentUnit: 'ml', isDefault: true },
      { unit: 'ml', label: 'Millilitres', equivalentValue: 1, equivalentUnit: 'ml' },
    ],
  },
  {
    id: 'fd_paneer_roll',
    name: 'Paneer kathi roll',
    category: 'fast_food',
    isVegetarian: true,
    defaultServingSize: 1,
    defaultServingUnit: 'piece',
    defaultEquivalentValue: 180,
    defaultEquivalentUnit: 'g',
    sourceLabel: 'recipe_estimate',
    sourceCitation: 'Paratha wrap with spiced paneer, onion & chutney',
    confidence: 'medium',
    basisAmount: 100,
    basisUnit: 'g',
    calories: 235,
    protein: 8.8,
    carbs: 24.5,
    fat: 11.2,
    saturatedFat: 4.6,
    fibre: 2.5,
    sodium: 390,
    servings: [
      { unit: 'piece', label: '1 regular roll (180 g)', equivalentValue: 180, equivalentUnit: 'g', isDefault: true },
      { unit: 'g', label: 'Grams', equivalentValue: 1, equivalentUnit: 'g' },
    ],
  },
  {
    id: 'fd_samosa',
    name: 'Potato samosa',
    category: 'fast_food',
    isVegetarian: true,
    defaultServingSize: 1,
    defaultServingUnit: 'piece',
    defaultEquivalentValue: 75,
    defaultEquivalentUnit: 'g',
    sourceLabel: 'recipe_estimate',
    sourceCitation: 'Standard fried pastry with spiced potato filling',
    confidence: 'medium',
    basisAmount: 100,
    basisUnit: 'g',
    calories: 308,
    protein: 4.8,
    carbs: 32.0,
    fat: 18.0,
    saturatedFat: 6.5,
    fibre: 3.1,
    sodium: 410,
    servings: [
      { unit: 'piece', label: '1 regular samosa (75 g)', equivalentValue: 75, equivalentUnit: 'g', isDefault: true },
      { unit: 'g', label: 'Grams', equivalentValue: 1, equivalentUnit: 'g' },
    ],
  },
  {
    id: 'fd_salad_cucumber',
    name: 'Cucumber-tomato-onion salad',
    category: 'sabzi',
    isVegetarian: true,
    defaultServingSize: 1,
    defaultServingUnit: 'bowl',
    defaultEquivalentValue: 100,
    defaultEquivalentUnit: 'g',
    sourceLabel: 'verified',
    sourceCitation: 'IFCT fresh raw salad vegetables average',
    confidence: 'high',
    basisAmount: 100,
    basisUnit: 'g',
    calories: 22,
    protein: 0.9,
    carbs: 4.5,
    fat: 0.2,
    fibre: 1.4,
    sodium: 10,
    servings: [
      { unit: 'bowl', label: '1 bowl salad (100 g)', equivalentValue: 100, equivalentUnit: 'g', isDefault: true },
      { unit: 'g', label: 'Grams', equivalentValue: 1, equivalentUnit: 'g' },
    ],
  },
  {
    id: 'fd_khichdi',
    name: 'Moong dal khichdi',
    category: 'dish',
    isVegetarian: true,
    defaultServingSize: 1,
    defaultServingUnit: 'bowl',
    defaultEquivalentValue: 220,
    defaultEquivalentUnit: 'g',
    sourceLabel: 'recipe_estimate',
    sourceCitation: 'Soft cooked rice & moong dal with light ghee',
    confidence: 'medium',
    basisAmount: 100,
    basisUnit: 'g',
    calories: 112,
    protein: 4.1,
    carbs: 18.6,
    fat: 2.3,
    fibre: 2.2,
    sodium: 210,
    servings: [
      { unit: 'bowl', label: '1 medium bowl (220 g)', equivalentValue: 220, equivalentUnit: 'g', isDefault: true },
      { unit: 'g', label: 'Grams', equivalentValue: 1, equivalentUnit: 'g' },
    ],
  },
  {
    id: 'fd_soya_chunks',
    name: 'Cooked soya chunk curry',
    category: 'protein',
    isVegetarian: true,
    defaultServingSize: 1,
    defaultServingUnit: 'bowl',
    defaultEquivalentValue: 150,
    defaultEquivalentUnit: 'g',
    sourceLabel: 'recipe_estimate',
    sourceCitation: 'Rehydrated soya chunks cooked in tomato-onion masala',
    confidence: 'medium',
    basisAmount: 100,
    basisUnit: 'g',
    calories: 132,
    protein: 14.5,
    carbs: 10.2,
    fat: 3.4,
    fibre: 3.8,
    sodium: 290,
    servings: [
      { unit: 'bowl', label: '1 medium katori (150 g)', equivalentValue: 150, equivalentUnit: 'g', isDefault: true },
      { unit: 'g', label: 'Grams', equivalentValue: 1, equivalentUnit: 'g' },
    ],
  },
];

let seededCatalog = false;

export async function ensureFoodCatalogSeeded(): Promise<void> {
  if (seededCatalog) return;
  for (const item of SEED_FOODS) {
    const exists = await db.select({ id: foodItems.id }).from(foodItems).where(eq(foodItems.id, item.id)).limit(1);
    if (exists.length === 0) {
      await db
        .insert(foodItems)
        .values({
          id: item.id,
          userId: null,
          name: item.name,
          category: item.category,
          isVegetarian: item.isVegetarian,
          isGlobal: true,
          defaultServingSize: item.defaultServingSize.toFixed(2),
          defaultServingUnit: item.defaultServingUnit,
          defaultEquivalentValue: item.defaultEquivalentValue.toFixed(2),
          defaultEquivalentUnit: item.defaultEquivalentUnit,
          sourceLabel: item.sourceLabel,
          sourceCitation: item.sourceCitation,
          confidence: item.confidence,
        })
        .onConflictDoNothing();

      await db
        .insert(foodNutrients)
        .values({
          foodItemId: item.id,
          basisAmount: item.basisAmount.toFixed(2),
          basisUnit: item.basisUnit,
          caloriesKcal: item.calories.toFixed(2),
          proteinG: item.protein.toFixed(2),
          carbsG: item.carbs.toFixed(2),
          fatG: item.fat.toFixed(2),
          saturatedFatG: item.saturatedFat !== undefined ? item.saturatedFat.toFixed(2) : null,
          fibreG: item.fibre.toFixed(2),
          sugarG: item.sugar !== undefined ? item.sugar.toFixed(2) : null,
          sodiumMg: item.sodium !== undefined ? item.sodium.toFixed(1) : null,
        })
        .onConflictDoNothing();

      for (let i = 0; i < item.servings.length; i++) {
        const s = item.servings[i];
        await db
          .insert(servingSizes)
          .values({
            id: `srv_${item.id}_${i}`,
            foodItemId: item.id,
            userId: null,
            unit: s.unit,
            label: s.label,
            equivalentValue: s.equivalentValue.toFixed(2),
            equivalentUnit: s.equivalentUnit,
            isDefault: Boolean(s.isDefault),
          })
          .onConflictDoNothing();
      }
    }
  }
  seededCatalog = true;
}

/**
 * Computes conservative, evidence-based nutritional estimates ONLY when
 * age, heightCm, weightKg, and activityLevel are all provided.
 * Uses Mifflin-St Jeor equation with gentle sustainable deficit caps.
 * Never produces crash diets (< 1200 kcal female / < 1500 kcal male / < 1350 kcal unspecified).
 */
export function calculateSafeNutritionTarget(params: {
  age: number | null;
  sex: string | null;
  heightCm: number | null;
  currentWeightKg: number | null;
  targetWeightKg: number | null;
  activityLevel: string;
  goalPace: string;
}): {
  ready: boolean;
  missingFields: string[];
  target?: {
    caloriesKcal: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
    fibreG: number;
    waterMl: number;
    bmrEstimate: number;
    tdeeEstimate: number;
    rationale: string;
  };
} {
  const missing: string[] = [];
  if (!params.age || params.age < 13 || params.age > 100) missing.push('age');
  if (!params.heightCm || params.heightCm < 120 || params.heightCm > 230) missing.push('height');
  if (!params.currentWeightKg || params.currentWeightKg < 30 || params.currentWeightKg > 250) missing.push('current weight (from Weight tracker)');
  if (!params.activityLevel || params.activityLevel === 'unspecified') missing.push('activity level');
  if (missing.length > 0) return { ready: false, missingFields: missing };

  const weight = params.currentWeightKg!;
  const height = params.heightCm!;
  const age = params.age!;

  // Mifflin-St Jeor (midpoint when sex is unspecified/other)
  const sexOffset = params.sex === 'male' ? 5 : params.sex === 'female' ? -161 : -78;
  const bmr = Math.round(10 * weight + 6.25 * height - 5 * age + sexOffset);

  const multMap: Record<string, number> = {
    sedentary: 1.2,
    lightly_active: 1.375,
    moderately_active: 1.55,
    very_active: 1.725,
  };
  const multiplier = multMap[params.activityLevel] ?? 1.2;
  const tdee = Math.round(bmr * multiplier);

  const wantsLoss = params.targetWeightKg !== null && params.targetWeightKg < weight - 0.5;
  let deficit = 0;
  if (wantsLoss) {
    deficit = params.goalPace === 'steady' ? 450 : params.goalPace === 'gentle' ? 300 : 0;
  }

  const floor = params.sex === 'male' ? 1500 : params.sex === 'female' ? 1200 : 1350;
  const calories = Math.max(floor, Math.round((tdee - deficit) / 10) * 10);

  // Evidence-based macro splits suited for sustainable lean-mass retention
  const refWeight = params.targetWeightKg && params.targetWeightKg < weight ? (weight + params.targetWeightKg) / 2 : weight;
  const proteinG = Math.round(Math.max(45, Math.min(180, refWeight * (wantsLoss ? 1.4 : 1.1))));
  const fatG = Math.round((calories * 0.27) / 9);
  const carbsG = Math.round(Math.max(80, (calories - proteinG * 4 - fatG * 9) / 4));
  const fibreG = Math.round(Math.max(25, Math.min(38, (calories / 1000) * 14)));
  const waterMl = Math.round(Math.max(2000, Math.min(4000, weight * 35)) / 50) * 50;

  const rationale = wantsLoss
    ? `Estimated using Mifflin-St Jeor (BMR ~${bmr} kcal, TDEE ~${tdee} kcal) with a gentle ${tdee - calories} kcal daily buffer to protect energy and lean mass. Consult a registered dietitian or physician before making major dietary changes.`
    : `Maintenance estimate using Mifflin-St Jeor (BMR ~${bmr} kcal, TDEE ~${tdee} kcal). Treat these as flexible guidelines rather than strict rules.`;

  return {
    ready: true,
    missingFields: [],
    target: { caloriesKcal: calories, proteinG, carbsG, fatG, fibreG, waterMl, bmrEstimate: bmr, tdeeEstimate: tdee, rationale },
  };
}
