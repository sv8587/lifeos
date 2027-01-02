import vbHealthPilates from '../assets/images/vb_health_pilates_1798882756330.jpg';
import vbHealthStrength from '../assets/images/vb_health_strength_1798882755667.jpg';
import vbTravelHorizon from '../assets/images/vb_travel_horizon_1798882755697.jpg';
import vbTravelMountains from '../assets/images/vb_travel_mountains_1798882756347.jpg';
import vbRelationshipsTable from '../assets/images/vb_relationships_table_1798882774179.jpg';
import vbKathakDance from '../assets/images/vb_kathak_dance_1798882774108.jpg';
import vbCreativeCamera from '../assets/images/vb_creative_camera_1798882773432.jpg';
import vbLifestyleHome from '../assets/images/vb_lifestyle_home_1798882772658.jpg';
import vbSpiritualityJournal from '../assets/images/vb_spirituality_journal_1798882774408.jpg';
import visionEditorialBanner from '../assets/images/vision_editorial_banner_1798877239315.jpg';
import heroEditorialStillLife from '../assets/images/hero_editorial_stilllife_1798877236916.jpg';
import authEditorialPanel from '../assets/images/auth_editorial_panel_1798877236665.jpg';
import collageTravelCity from '../assets/images/collage_travel_city_1798883671855.jpg';
import collageHealthTea from '../assets/images/collage_health_tea_1798883672066.jpg';
import collageFriendsPicnic from '../assets/images/collage_friends_picnic_1798883672759.jpg';
import collageKathakDrape from '../assets/images/collage_kathak_drape_1798883672865.jpg';
import collageLifestyleKeys from '../assets/images/collage_lifestyle_keys_1798883673500.jpg';
import collageGrowthBooks from '../assets/images/collage_growth_books_1798883673232.jpg';
import vb27KathakTwirl from '../assets/images/vb27_kathak_twirl_1798884358785.jpg';
import vb27FamilySparklers from '../assets/images/vb27_family_sparklers_1798884356420.jpg';
import vb27MindfulSunrise from '../assets/images/vb27_mindful_sunrise_1798884356804.jpg';

export interface CuratedVisionAsset {
  key: string;
  label: string;
  category: string;
  url: string;
}

export const CURATED_VISION_ASSETS: CuratedVisionAsset[] = [
  { key: 'asset:vb27_kathak_twirl', label: 'Kathak Heritage Twirl', category: 'Creativity', url: vb27KathakTwirl },
  { key: 'asset:vb27_family_sparklers', label: 'Sparklers & Loved Ones', category: 'Relationships', url: vb27FamilySparklers },
  { key: 'asset:vb27_mindful_sunrise', label: 'Sunrise Terrace & Calm', category: 'Growth', url: vb27MindfulSunrise },
  { key: 'asset:vb_health_pilates', label: 'Sunlit Pilates Studio', category: 'Health', url: vbHealthPilates },
  { key: 'asset:collage_health_tea', label: 'Herbal Tea & Yoga Mat', category: 'Health', url: collageHealthTea },
  { key: 'asset:vb_health_strength', label: 'Strength & Linen', category: 'Health', url: vbHealthStrength },
  { key: 'asset:vb_travel_horizon', label: 'Coastal Archway', category: 'Travel', url: vbTravelHorizon },
  { key: 'asset:collage_travel_city', label: 'Golden Balcony Café', category: 'Travel', url: collageTravelCity },
  { key: 'asset:vb_travel_mountains', label: 'Misty Alpine Dawn', category: 'Travel', url: vbTravelMountains },
  { key: 'asset:collage_friends_picnic', label: 'Celebration Picnic', category: 'Relationships', url: collageFriendsPicnic },
  { key: 'asset:vb_relationships_table', label: 'Candlelit Table', category: 'Relationships', url: vbRelationshipsTable },
  { key: 'asset:collage_kathak_drape', label: 'Burgundy Silk & Ghungroo', category: 'Creativity', url: collageKathakDrape },
  { key: 'asset:vb_kathak_dance', label: 'Kathak Rhythm & Grace', category: 'Creativity', url: vbKathakDance },
  { key: 'asset:vb_creative_camera', label: 'Film Camera & Sketchbook', category: 'Creativity', url: vbCreativeCamera },
  { key: 'asset:collage_lifestyle_keys', label: 'Brass Keys & Planner', category: 'Lifestyle', url: collageLifestyleKeys },
  { key: 'asset:vb_lifestyle_home', label: 'Ivory Sanctuary Corner', category: 'Lifestyle', url: vbLifestyleHome },
  { key: 'asset:vision_editorial_banner', label: 'Study Desk & Espresso', category: 'Lifestyle', url: visionEditorialBanner },
  { key: 'asset:collage_growth_books', label: 'Linen Books & Candle', category: 'Growth', url: collageGrowthBooks },
  { key: 'asset:vb_spirituality_journal', label: 'Morning Journal & Flame', category: 'Growth', url: vbSpiritualityJournal },
  { key: 'asset:hero_editorial_stilllife', label: 'Burgundy Pen & Linen', category: 'Editorial', url: heroEditorialStillLife },
  { key: 'asset:auth_editorial_panel', label: 'Candlelit Burgundy Study', category: 'Editorial', url: authEditorialPanel },
];

const ASSET_MAP = new Map<string, string>(CURATED_VISION_ASSETS.map((a) => [a.key, a.url]));

export function resolveVisionImageSrc(
  src: string | null | undefined,
  mediaMap: Record<string, string> = {},
): string | null {
  if (!src) return null;
  if (src.startsWith('asset:')) {
    return ASSET_MAP.get(src) || null;
  }
  if (src.startsWith('media:')) {
    const id = src.slice(6);
    return mediaMap[id] || null;
  }
  if (src.startsWith('https://') || src.startsWith('http://')) {
    return src;
  }
  return null;
}

/**
 * Resize an uploaded image file cleanly in the browser to max 1100px JPEG
 * so uploads save reliably in PostgreSQL and load instantaneously.
 */
export async function compressUploadedImageFile(file: File): Promise<{
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  dataBase64: string;
  filename: string;
  sizeBytes: number;
}> {
  const allowed = new Set(['image/jpeg', 'image/png', 'image/webp']);
  if (!allowed.has(file.type)) {
    throw new Error('Please upload a JPG, PNG, or WebP image.');
  }
  if (file.size > 8 * 1024 * 1024) {
    throw new Error('Image must be smaller than 8 MB.');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not process image.'));
    el.src = dataUrl;
  });

  const MAX_DIM = 1100;
  let { width, height } = img;
  if (width > MAX_DIM || height > MAX_DIM) {
    const ratio = Math.min(MAX_DIM / width, MAX_DIM / height);
    width = Math.max(1, Math.round(width * ratio));
    height = Math.max(1, Math.round(height * ratio));
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable.');
  ctx.drawImage(img, 0, 0, width, height);

  const output = canvas.toDataURL('image/jpeg', 0.8);
  const base64 = output.split(',')[1] || '';
  const approxBytes = Math.round((base64.length * 3) / 4);
  if (approxBytes > 1_200_000) {
    throw new Error('Compressed image is still too large. Please pick a smaller image.');
  }
  return {
    mimeType: 'image/jpeg',
    dataBase64: base64,
    filename: file.name.slice(0, 120),
    sizeBytes: approxBytes,
  };
}
