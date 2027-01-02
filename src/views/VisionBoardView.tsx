import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Check,
  Image as ImageIcon,
  Layers,
  Loader2,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { VisionBoardAffirmation, VisionBoardImageRef } from '../db/schema';
import { ScrapbookPhotoCard } from '../components/vision/ScrapbookPhotoCard';
import { VisionImagePicker } from '../components/vision/VisionImagePicker';
import { ConfirmDialog, ModalShell } from '../components/ui/LifePrimitives';
import { auth, authFetch } from '../lib/firebase';
import { resolveVisionImageSrc } from '../lib/visionBoardAssets';
import { DEFAULT_HERO_IMAGES, VISION_BOARD_YEAR } from '../lib/visionBoardDefaults';
import { useAppStore } from '../store/useAppStore';
import type { NavSection } from '../types';

interface VisionBoardRecord {
  id: string;
  year: number;
  title: string;
  mainAffirmation: string;
  supportingMessage: string;
  heroIntention: string;
  layoutMode: 'editorial' | 'gallery';
  heroImages: VisionBoardImageRef[];
  affirmations: VisionBoardAffirmation[];
  categories: unknown[];
  goals: unknown[];
  destinations: unknown[];
  journalPrompts: string[];
  hidePrivateHealthDetails: boolean;
  updatedAt?: string;
}

interface ApiResponse {
  exists: boolean;
  board: VisionBoardRecord | null;
  mediaMap: Record<string, string>;
}

interface BoardErrorState {
  code: string;
  title: string;
  message: string;
}

function classifyClientError(input: {
  status?: number;
  serverCode?: string;
  serverError?: string;
  isNonJson?: boolean;
  err?: unknown;
}): BoardErrorState {
  const { status, serverCode, serverError, isNonJson, err } = input;
  if (serverCode === 'AUTH_REQUIRED' || serverCode === 'AUTH_INVALID' || status === 401 || status === 403) {
    return {
      code: serverCode || 'AUTH_REQUIRED',
      title: 'Sign-in required',
      message: 'Your session is not ready or has expired. Please sign in again to view your Vision Board.',
    };
  }
  if (serverCode === 'DB_SCHEMA_MISSING') {
    return {
      code: serverCode,
      title: 'Vision Board setup needed',
      message:
        serverError ||
        'The Vision Board database tables are not set up in this environment yet. Sync the database schema to enable your saved collage.',
    };
  }
  if (serverCode === 'DB_PERMISSION_DENIED') {
    return {
      code: serverCode,
      title: 'Database access unavailable',
      message: serverError || 'Database permissions prevented loading your Vision Board.',
    };
  }
  if (serverCode === 'DB_UNAVAILABLE') {
    return {
      code: serverCode,
      title: 'Database unavailable',
      message: serverError || 'The database is temporarily unavailable. Please try again in a moment.',
    };
  }
  if (status === 404) {
    return {
      code: 'NOT_FOUND',
      title: 'Vision Board unavailable',
      message: 'The Vision Board service endpoint could not be reached on this deployment.',
    };
  }
  if (status === 502 || status === 503 || status === 504) {
    return {
      code: 'BACKEND_UNAVAILABLE',
      title: 'Service temporarily unavailable',
      message: serverError || 'The server is temporarily unavailable. Please try again in a moment.',
    };
  }
  if (isNonJson) {
    return {
      code: 'NON_JSON',
      title: 'Unexpected server response',
      message: 'The server returned an unexpected response while loading your Vision Board.',
    };
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      code: 'OFFLINE',
      title: 'You are offline',
      message: 'Reconnect to the internet to load your saved Vision Board.',
    };
  }
  if (err instanceof TypeError) {
    return {
      code: 'NETWORK_ERROR',
      title: 'Connection interrupted',
      message: 'Could not reach the LifeOS server. Check your connection and try again.',
    };
  }
  return {
    code: serverCode || 'DB_ERROR',
    title: 'Could not load board',
    message:
      serverError ||
      (err instanceof Error && err.message ? err.message : 'Could not load your Vision Board.'),
  };
}

interface VisionBoardViewProps {
  onEnterApp?: (targetNav?: NavSection) => void;
  playOpeningAnimation?: boolean;
  isInternalVisit?: boolean;
}

const makeId = (prefix: string) => `${prefix}_${Math.random().toString(36).slice(2, 10)}`;

const shouldPromoteLegacySeed = (images: VisionBoardImageRef[] | undefined): boolean => {
  if (!Array.isArray(images) || images.length === 0) return true;
  // Never overwrite any board that contains user-uploaded photos or already uses the final vb27 layout
  if (images.some((i) => i.src.startsWith('media:') || i.id.startsWith('vb27_'))) return false;
  // Upgrade earlier un-curated seeds (hero_* / cl_*) cleanly to the final 12-photo single-screen composition
  return images.every((i) => i.id.startsWith('hero_') || i.id.startsWith('cl_'));
};

export const VisionBoardView: React.FC<VisionBoardViewProps> = ({
  onEnterApp,
  playOpeningAnimation = true,
  isInternalVisit = false,
}) => {
  const preferences = useAppStore((s) => s.preferences);
  const setActiveNav = useAppStore((s) => s.setActiveNav);
  const pushToast = useAppStore((s) => s.pushToast);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<BoardErrorState | null>(null);
  const [exists, setExists] = useState(true);
  const [board, setBoard] = useState<VisionBoardRecord | null>(null);
  const [snapshot, setSnapshot] = useState<VisionBoardRecord | null>(null);
  const [mediaMap, setMediaMap] = useState<Record<string, string>>({});
  const loadRequestIdRef = useRef(0);

  const [editMode, setEditMode] = useState(false);
  const [saving, setSaving] = useState(false);
  const [initializing, setInitializing] = useState(false);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>('idle');

  // Cinematic opening animation state (clears cleanly after settling so hover/drag/parallax stay instant)
  const animationsEnabled = preferences?.visionBoardAnimations !== false;
  const [openingRunId, setOpeningRunId] = useState(0);
  const [animating, setAnimating] = useState(false);
  const hasPlayedRef = useRef(false);

  // Subtle desktop-only mouse parallax (disabled on touch devices & reduced motion)
  const [parallax, setParallax] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const canParallaxRef = useRef(false);

  // Dragging state on the desktop collage canvas
  const canvasRef = useRef<HTMLDivElement>(null);
  const dragStateRef = useRef<{
    imageId: string;
    startClientX: number;
    startClientY: number;
    originX: number;
    originY: number;
    moved: boolean;
  } | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);

  // Modals
  const [selectedImageId, setSelectedImageId] = useState<string | null>(null);
  const [imageDraft, setImageDraft] = useState<VisionBoardImageRef | null>(null);
  const [pickerState, setPickerState] = useState<{
    open: boolean;
    title: string;
    initialImage: Pick<VisionBoardImageRef, 'src' | 'caption'> | null;
    onApply: (choice: { src: string; caption: string }) => void;
  }>({ open: false, title: 'Choose photograph', initialImage: null, onApply: () => {} });
  const [textModalOpen, setTextModalOpen] = useState(false);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const isReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const isFinePointer = window.matchMedia?.('(pointer: fine)').matches;
    canParallaxRef.current = Boolean(isFinePointer && !isReduced);
  }, []);

  const triggerOpeningSequence = useCallback(() => {
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setAnimating(false);
      return;
    }
    setOpeningRunId((n) => n + 1);
    setAnimating(true);
  }, []);

  useEffect(() => {
    if (!animating) return;
    const timer = window.setTimeout(() => setAnimating(false), 1850);
    return () => window.clearTimeout(timer);
  }, [animating, openingRunId]);

  const persistBoard = useCallback(
    async (next: VisionBoardRecord, patchOnly?: Partial<VisionBoardRecord>) => {
      setBoard(next);
      setSaving(true);
      setSaveState('saving');
      try {
        const payload = patchOnly ?? {
          title: next.title,
          mainAffirmation: next.mainAffirmation,
          supportingMessage: next.supportingMessage,
          heroIntention: next.heroIntention,
          heroImages: next.heroImages,
          affirmations: next.affirmations,
        };
        const res = await authFetch(`/api/vision-board/${VISION_BOARD_YEAR}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        const data = (await res.json().catch(() => ({}))) as { board?: VisionBoardRecord; error?: string };
        if (!res.ok || !data.board) {
          throw new Error(data.error || 'Could not save your vision board.');
        }
        setBoard(data.board);
        setSaveState('saved');
        window.setTimeout(() => setSaveState((s) => (s === 'saved' ? 'idle' : s)), 1600);
      } catch (err) {
        setSaveState('idle');
        pushToast(err instanceof Error ? err.message : 'Save failed.', 'error');
      } finally {
        setSaving(false);
      }
    },
    [pushToast],
  );

  const loadBoard = useCallback(async () => {
    const reqId = ++loadRequestIdRef.current;
    setLoading(true);
    setError(null);
    try {
      await auth.authStateReady();
      if (loadRequestIdRef.current !== reqId) return;
      if (!auth.currentUser) {
        setError(classifyClientError({ serverCode: 'AUTH_REQUIRED' }));
        return;
      }
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setError(classifyClientError({}));
        return;
      }

      const res = await authFetch(`/api/vision-board/${VISION_BOARD_YEAR}`);
      if (loadRequestIdRef.current !== reqId) return;

      const contentType = res.headers.get('content-type') || '';
      const isJson = contentType.includes('application/json');
      const data = isJson
        ? ((await res.json().catch(() => null)) as (Partial<ApiResponse> & { error?: string; code?: string }) | null)
        : null;

      if (!res.ok) {
        setError(
          classifyClientError({
            status: res.status,
            serverCode: data?.code,
            serverError: data?.error,
            isNonJson: !isJson,
          }),
        );
        return;
      }
      if (!isJson || !data) {
        setError(classifyClientError({ isNonJson: true }));
        return;
      }

      setMediaMap(data.mediaMap || {});
      if (data.exists && data.board) {
        setExists(true);
        if (shouldPromoteLegacySeed(data.board.heroImages)) {
          const upgraded: VisionBoardRecord = { ...data.board, heroImages: DEFAULT_HERO_IMAGES };
          setBoard(upgraded);
          void authFetch(`/api/vision-board/${VISION_BOARD_YEAR}`, {
            method: 'PUT',
            body: JSON.stringify({ heroImages: DEFAULT_HERO_IMAGES }),
          }).catch(() => undefined);
        } else {
          setBoard(data.board);
        }
      } else {
        setExists(false);
        setBoard(null);
      }
    } catch (err) {
      if (loadRequestIdRef.current !== reqId) return;
      setError(classifyClientError({ err }));
    } finally {
      if (loadRequestIdRef.current === reqId) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void loadBoard();
  }, [loadBoard]);

  // Kick off the cinematic opening sequence once board is ready on fresh launch
  useEffect(() => {
    if (loading || !exists || !board || hasPlayedRef.current) return;
    hasPlayedRef.current = true;
    if (playOpeningAnimation && animationsEnabled) {
      triggerOpeningSequence();
    }
  }, [loading, exists, board, playOpeningAnimation, animationsEnabled, triggerOpeningSequence]);

  const handleInitBoard = async () => {
    setInitializing(true);
    setError(null);
    try {
      await auth.authStateReady();
      if (!auth.currentUser) {
        setError(classifyClientError({ serverCode: 'AUTH_REQUIRED' }));
        return;
      }
      const res = await authFetch(`/api/vision-board/${VISION_BOARD_YEAR}/init`, { method: 'POST' });
      const contentType = res.headers.get('content-type') || '';
      const isJson = contentType.includes('application/json');
      const data = isJson
        ? ((await res.json().catch(() => null)) as (Partial<ApiResponse> & { error?: string; code?: string }) | null)
        : null;
      if (!res.ok || !data?.board) {
        setError(
          classifyClientError({
            status: res.status,
            serverCode: data?.code,
            serverError: data?.error || 'Could not create your 2027 Vision Board.',
            isNonJson: !isJson,
          }),
        );
        return;
      }
      setBoard(data.board);
      setExists(true);
      if (animationsEnabled) triggerOpeningSequence();
    } catch (err) {
      setError(classifyClientError({ err }));
    } finally {
      setInitializing(false);
    }
  };

  const handleEnterApp = (targetNav: NavSection = 'dashboard') => {
    if (onEnterApp) {
      onEnterApp(targetNav);
    } else {
      setActiveNav(targetNav);
    }
  };

  const handleMediaAdded = (mediaId: string, dataUrl: string) => {
    setMediaMap((prev) => ({ ...prev, [mediaId]: dataUrl }));
  };

  // Subtle mouse parallax handler on desktop
  const handleMouseMoveParallax = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!canParallaxRef.current || !animationsEnabled || editMode || animating) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / Math.max(1, rect.width) - 0.5;
    const ny = (e.clientY - rect.top) / Math.max(1, rect.height) - 0.5;
    setParallax({ x: nx, y: ny });
  };

  const handleMouseLeaveParallax = () => {
    setParallax({ x: 0, y: 0 });
  };

  // Drag handlers for desktop collage in Edit Mode
  const handlePhotoPointerDown = (e: React.PointerEvent<HTMLDivElement>, img: VisionBoardImageRef) => {
    if (!editMode || e.button !== 0) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      imageId: img.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      originX: img.x ?? 10,
      originY: img.y ?? 10,
      moved: false,
    };
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    const canvas = canvasRef.current;
    if (!drag || !canvas || !board) return;
    const dx = e.clientX - drag.startClientX;
    const dy = e.clientY - drag.startClientY;
    if (!drag.moved && Math.hypot(dx, dy) < 5) return;
    drag.moved = true;
    setDraggingId(drag.imageId);
    const rect = canvas.getBoundingClientRect();
    const nextX = Math.max(0, Math.min(86, Number((drag.originX + (dx / rect.width) * 100).toFixed(2))));
    const nextY = Math.max(0, Math.min(86, Number((drag.originY + (dy / rect.height) * 100).toFixed(2))));
    setBoard((prev) => {
      if (!prev) return prev;
      const maxZ = prev.heroImages.reduce((m, item) => Math.max(m, item.zIndex ?? 20), 20);
      return {
        ...prev,
        heroImages: prev.heroImages.map((item) =>
          item.id === drag.imageId
            ? { ...item, x: nextX, y: nextY, zIndex: Math.min(60, item.zIndex === maxZ ? maxZ : maxZ + 1) }
            : item,
        ),
      };
    });
  };

  const handleCanvasPointerUp = () => {
    const drag = dragStateRef.current;
    if (!drag) return;
    dragStateRef.current = null;
    if (drag.moved && board) {
      setDraggingId(null);
      void persistBoard(board, { heroImages: board.heroImages });
    } else {
      setDraggingId(null);
    }
  };

  const openPhotoEditor = (img: VisionBoardImageRef) => {
    setSelectedImageId(img.id);
    setImageDraft({ ...img });
  };

  const handleSaveImageDraft = () => {
    if (!board || !imageDraft) return;
    const nextImages = board.heroImages.map((item) => (item.id === imageDraft.id ? imageDraft : item));
    void persistBoard({ ...board, heroImages: nextImages }, { heroImages: nextImages });
    setSelectedImageId(null);
    setImageDraft(null);
    pushToast('Photograph saved.', 'success');
  };

  const handleRemoveImage = (imageId: string) => {
    if (!board || board.heroImages.length <= 1) return;
    const nextImages = board.heroImages
      .filter((item) => item.id !== imageId)
      .map((item, idx) => ({ ...item, position: idx }));
    void persistBoard({ ...board, heroImages: nextImages }, { heroImages: nextImages });
    setSelectedImageId(null);
    setImageDraft(null);
    pushToast('Photograph removed.', 'info');
  };

  const handleAddPhoto = () => {
    if (!board) return;
    if (board.heroImages.length >= 24) {
      pushToast('Keep up to 24 photographs so your board stays balanced.', 'info');
      return;
    }
    setPickerState({
      open: true,
      title: 'Add a photograph to your 2027 collage',
      initialImage: null,
      onApply: ({ src, caption }) => {
        const maxZ = board.heroImages.reduce((m, it) => Math.max(m, it.zIndex ?? 20), 20);
        const newImg: VisionBoardImageRef = {
          id: makeId('vb27_user'),
          src,
          caption: caption || 'New dream',
          note: '',
          position: board.heroImages.length,
          x: 42,
          y: 36,
          width: 13.8,
          rotation: board.heroImages.length % 2 === 0 ? 2 : -2,
          zIndex: Math.min(38, maxZ + 1),
          frameStyle: 'polaroid',
          tapePosition: 'top',
          aspect: 'landscape',
        };
        const nextImages = [...board.heroImages, newImg];
        void persistBoard({ ...board, heroImages: nextImages }, { heroImages: nextImages });
        pushToast('Photograph added.', 'success');
      },
    });
  };

  const handleToggleEditMode = () => {
    if (!board) return;
    if (!editMode) {
      setSnapshot(JSON.parse(JSON.stringify(board)) as VisionBoardRecord);
      setAnimating(false);
      setParallax({ x: 0, y: 0 });
      setEditMode(true);
    } else {
      void persistBoard(board);
      setEditMode(false);
      setSnapshot(null);
    }
  };

  const handleUndo = () => {
    if (!snapshot) return;
    void persistBoard(snapshot);
    setSnapshot(null);
    setEditMode(false);
    pushToast('Previous layout restored.', 'info');
  };

  const handleResetToDefault = () => {
    if (!board) return;
    const nextImages = DEFAULT_HERO_IMAGES.map((img) => ({ ...img }));
    void persistBoard({ ...board, heroImages: nextImages }, { heroImages: nextImages });
    setResetConfirmOpen(false);
    pushToast('Collage reset to default 12-photo arrangement.', 'success');
  };

  const sortedImages = useMemo(
    () =>
      [...(board?.heroImages || [])].sort(
        (a, b) => (a.zIndex ?? a.position ?? 0) - (b.zIndex ?? b.position ?? 0),
      ),
    [board?.heroImages],
  );

  // --- LOADING STATE ---
  if (loading) {
    return (
      <div className="w-screen h-[100svh] scrapbook-canvas flex items-center justify-center p-6">
        <div className="flex items-center gap-3 text-[#651C2B] dark:text-[#E4CDAF]">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span className="font-display italic text-lg">Unfolding 2027...</span>
        </div>
      </div>
    );
  }

  // --- ERROR STATE ---
  if (error && !board) {
    return (
      <div className="w-screen h-[100svh] scrapbook-canvas flex items-center justify-center p-6">
        <div className="max-w-sm w-full rounded-[3px] bg-[#FCF8F2] p-8 scrapbook-paper-shadow text-center space-y-4">
          <h1 className="font-display text-2xl text-[#3B101B]">{error.title}</h1>
          <p className="text-xs text-[#6E565D] leading-relaxed">{error.message}</p>
          <div className="flex items-center justify-center gap-2.5">
            <button type="button" onClick={() => void loadBoard()} className="life-btn-primary">
              <RefreshCw className="h-3.5 w-3.5" />
              Retry
            </button>
            <button type="button" onClick={() => handleEnterApp('dashboard')} className="life-btn-secondary">
              Enter LifeOS
            </button>
          </div>
        </div>
      </div>
    );
  }

  // --- FIRST-TIME SETUP ---
  if (!exists || !board) {
    return (
      <div className="w-screen h-[100svh] scrapbook-canvas flex items-center justify-center p-6">
        <div className="relative max-w-md w-full bg-[#FCF8F2] px-10 py-12 scrapbook-paper-shadow text-center space-y-5">
          <span aria-hidden="true" className="scrapbook-washi-champagne absolute -top-2.5 left-1/2 -translate-x-1/2 w-16 h-4.5 -rotate-2" />
          <h1 className="font-display text-4xl tracking-[0.06em] font-semibold text-[#3B101B]">
            VISION BOARD
            <span className="block italic text-5xl text-[#651C2B] mt-1 font-medium">2027</span>
          </h1>
          <p className="font-handwriting text-xl text-[#8E4655]">
            Dream boldly. Live fully. Become intentionally.
          </p>
          <div className="pt-2 flex flex-col items-center gap-2.5">
            <button
              type="button"
              disabled={initializing}
              onClick={() => void handleInitBoard()}
              className="inline-flex items-center gap-2 rounded-full bg-[#3B101B] text-[#F7F0E8] px-7 py-2.5 text-xs font-medium tracking-wide hover:bg-[#651C2B] transition-colors disabled:opacity-60"
            >
              {initializing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
              Open my 2027 Collage
            </button>
            <button
              type="button"
              onClick={() => handleEnterApp('dashboard')}
              className="text-[11px] text-[#6E565D] hover:underline"
            >
              Enter LifeOS
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      key={openingRunId}
      onMouseMove={handleMouseMoveParallax}
      onMouseLeave={handleMouseLeaveParallax}
      className="relative w-full min-h-[100svh] lg:h-[100svh] lg:overflow-hidden overflow-x-hidden scrapbook-canvas text-[#3B101B]"
    >
      {/* Layer 1: Background warm ambient burgundy glow */}
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed inset-0 z-0 ${animating ? 'vb-anim-bg' : ''} ${
          animationsEnabled ? 'vb-ambient-light' : 'opacity-50'
        }`}
        style={{
          backgroundImage:
            'radial-gradient(ellipse at 50% 48%, rgba(142, 70, 85, 0.14) 0%, transparent 56%), radial-gradient(circle at 10% 10%, rgba(228, 205, 175, 0.25) 0%, transparent 35%), radial-gradient(circle at 90% 90%, rgba(215, 166, 173, 0.2) 0%, transparent 38%)',
        }}
      />

      {/* Layer 5: Discreet Floating Corner Actions (NO full-width top bar!) */}
      <div
        style={animating ? ({ '--vb-fade-delay': '1.25s' } as React.CSSProperties) : undefined}
        className={`fixed top-3.5 right-3.5 z-50 flex items-center gap-2 ${
          animating ? 'vb-anim-fade' : ''
        }`}
      >
        {saveState === 'saving' && (
          <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-[#FCF8F2]/88 px-2.5 py-1 text-[10px] text-[#8E4655] scrapbook-paper-shadow">
            <Loader2 className="h-2.5 w-2.5 animate-spin" />
            Saving
          </span>
        )}
        {saveState === 'saved' && (
          <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-[#FCF8F2]/88 px-2.5 py-1 text-[10px] text-[#5C6640] scrapbook-paper-shadow">
            <Check className="h-2.5 w-2.5" />
            Saved
          </span>
        )}

        {isInternalVisit && animationsEnabled && !editMode && (
          <button
            type="button"
            onClick={triggerOpeningSequence}
            title="Replay opening animation"
            aria-label="Replay opening animation"
            className="inline-flex items-center justify-center rounded-full bg-[#FCF8F2]/86 backdrop-blur-md border border-[#3B101B]/12 p-1.5 text-[#651C2B] hover:bg-[#FCF8F2] transition-colors scrapbook-paper-shadow"
          >
            <Play className="h-3 w-3" />
          </button>
        )}

        <button
          type="button"
          onClick={handleToggleEditMode}
          disabled={saving}
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-medium backdrop-blur-md border transition-all duration-200 scrapbook-paper-shadow ${
            editMode
              ? 'bg-[#651C2B] text-[#F7F0E8] border-[#651C2B]'
              : 'bg-[#FCF8F2]/88 text-[#3B101B] border-[#3B101B]/15 hover:bg-[#FCF8F2] hover:border-[#651C2B]/35'
          }`}
        >
          {editMode ? <Check className="h-3 w-3" /> : <Pencil className="h-3 w-3" />}
          <span>{editMode ? 'Done' : 'Edit Board'}</span>
        </button>

        <button
          type="button"
          onClick={() => handleEnterApp('dashboard')}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#3B101B] text-[#F7F0E8] px-3.5 py-1.5 text-[11px] font-medium tracking-wide border border-[#E4CDAF]/20 transition-all duration-300 hover:bg-[#651C2B] hover:scale-[1.02] active:scale-[0.98] scrapbook-paper-shadow whitespace-nowrap"
        >
          <span>Enter LifeOS</span>
          <ArrowRight className="h-3 w-3" />
        </button>
      </div>

      {/* ==================== DESKTOP SINGLE-SCREEN COLLAGE (100vw × 100svh, zero scroll) ==================== */}
      <div
        ref={canvasRef}
        onPointerMove={handleCanvasPointerMove}
        onPointerUp={handleCanvasPointerUp}
        onPointerCancel={handleCanvasPointerUp}
        className="hidden lg:block relative w-full h-[100svh] overflow-hidden z-20"
      >
        {/* Subtle faint decorative paper framing elements strictly behind photos (Layer 2) */}
        <div
          aria-hidden="true"
          style={{
            transform: `translate3d(${(parallax.x * -6).toFixed(1)}px, ${(parallax.y * -6).toFixed(1)}px, 0)`,
          }}
          className="pointer-events-none absolute inset-[2.2%] border border-[#3B101B]/[0.06] rounded-[4px] z-10 transition-transform duration-300 ease-out"
        />

        {/* Layer 3: Surrounding Photographs (6 clusters, 12 unique photos, zero overlap with title) */}
        {sortedImages.map((img, idx) => {
          const depth = ((idx % 3) + 1) * 2.2;
          return (
            <ScrapbookPhotoCard
              key={img.id}
              image={img}
              resolvedUrl={resolveVisionImageSrc(img.src, mediaMap)}
              editMode={editMode}
              isSelected={selectedImageId === img.id}
              isDragging={draggingId === img.id}
              animateOpening={animating}
              openingIndex={idx}
              parallaxX={parallax.x * depth}
              parallaxY={parallax.y * depth}
              onPointerDown={(e) => handlePhotoPointerDown(e, img)}
              onClick={() => openPhotoEditor(img)}
            />
          );
        })}

        {/* Layer 4: Unobstructed Dominant Central Title — ONLY "VISION BOARD 2027" */}
        <div
          style={{
            left: '35.5%',
            top: '32.5%',
            width: '29%',
            transform: `translate3d(${(parallax.x * 1.4).toFixed(1)}px, ${(parallax.y * 1.4).toFixed(1)}px, 0)`,
          }}
          className="pointer-events-none absolute z-40 flex items-center justify-center transition-transform duration-300 ease-out"
        >
          <div
            className={`relative w-full bg-[#FCF8F2] px-6 py-7 xl:px-8 xl:py-9 text-center rounded-[3px] scrapbook-paper-shadow border border-[#3B101B]/8 pointer-events-auto ${
              animating ? 'vb-anim-title' : ''
            }`}
          >
            {/* Subtle corner washi tape kept cleanly away from typography */}
            <span
              aria-hidden="true"
              className="scrapbook-washi-champagne absolute -top-2.5 left-5 w-14 h-4 -rotate-[18deg]"
            />
            <span
              aria-hidden="true"
              className="scrapbook-washi-blush absolute -bottom-2 right-5 w-14 h-4 -rotate-[14deg]"
            />
            <h1 className="font-display text-[2.2rem] xl:text-[2.85rem] leading-[0.98] font-semibold tracking-[0.09em] text-[#3B101B]">
              VISION
              <br />
              BOARD
            </h1>
            <p className="font-display italic text-[2.55rem] xl:text-[3.25rem] leading-[1.02] font-medium tracking-[0.04em] text-[#651C2B] mt-1">
              {board.year}
            </p>
            {board.mainAffirmation && (
              <p
                style={animating ? ({ '--vb-fade-delay': '1.15s' } as React.CSSProperties) : undefined}
                className={`mt-3 font-handwriting text-[1.15rem] xl:text-[1.32rem] leading-tight text-[#8E4655] px-2 ${
                  animating ? 'vb-anim-fade' : ''
                }`}
              >
                {board.mainAffirmation}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* ==================== SEPARATELY COMPOSED MOBILE COLLAGE ==================== */}
      <div className="lg:hidden relative z-20 px-4 pt-16 pb-10 flex flex-col gap-5 max-w-lg mx-auto">
        {/* Top Travel pair */}
        <div className="grid grid-cols-2 gap-3.5">
          {sortedImages.slice(0, 2).map((img, i) => (
            <ScrapbookPhotoCard
              key={img.id}
              image={img}
              resolvedUrl={resolveVisionImageSrc(img.src, mediaMap)}
              editMode={editMode}
              responsive
              animateOpening={animating}
              openingIndex={i}
              onClick={() => openPhotoEditor(img)}
            />
          ))}
        </div>

        {/* Central Title */}
        <div
          className={`relative bg-[#FCF8F2] px-6 py-6 text-center rounded-[3px] scrapbook-paper-shadow border border-[#3B101B]/8 ${
            animating ? 'vb-anim-title' : ''
          }`}
        >
          <span
            aria-hidden="true"
            className="scrapbook-washi-champagne absolute -top-2 left-1/2 -translate-x-1/2 w-14 h-4 -rotate-2"
          />
          <h1 className="font-display text-3xl sm:text-4xl leading-[0.98] font-semibold tracking-[0.09em] text-[#3B101B]">
            VISION BOARD
          </h1>
          <p className="font-display italic text-4xl text-[#651C2B] mt-0.5">{board.year}</p>
          {board.mainAffirmation && (
            <p className="mt-2 font-handwriting text-lg text-[#8E4655] leading-tight">
              {board.mainAffirmation}
            </p>
          )}
        </div>

        {/* Remaining surrounding photographs in balanced 2-col masonry */}
        <div className="grid grid-cols-2 gap-3.5 items-start">
          {sortedImages.slice(2).map((img, i) => (
            <div key={img.id} className={i % 2 === 1 ? 'mt-3' : ''}>
              <ScrapbookPhotoCard
                image={img}
                resolvedUrl={resolveVisionImageSrc(img.src, mediaMap)}
                editMode={editMode}
                responsive
                animateOpening={animating}
                openingIndex={i + 2}
                onClick={() => openPhotoEditor(img)}
              />
            </div>
          ))}
        </div>
      </div>

      {/* ==================== EDIT MODE FLOATING TOOLBAR ==================== */}
      {editMode && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 max-w-[94vw] overflow-x-auto no-scrollbar">
          <div className="flex items-center gap-1.5 rounded-full bg-[#3B101B]/95 backdrop-blur-md text-[#F7F0E8] px-3 py-1.5 border border-[#E4CDAF]/25 scrapbook-paper-shadow whitespace-nowrap">
            <span className="hidden sm:inline font-handwriting text-sm text-[#E4CDAF] px-1.5">
              Drag photos to arrange
            </span>
            <button
              type="button"
              onClick={handleAddPhoto}
              className="inline-flex items-center gap-1 rounded-full bg-[#E4CDAF] text-[#220B12] px-3 py-1 text-[11px] font-medium hover:opacity-95"
            >
              <Plus className="h-3 w-3" />
              Add Photo
            </button>
            <button
              type="button"
              onClick={() => setTextModalOpen(true)}
              className="inline-flex items-center gap-1 rounded-full hover:bg-[#F7F0E8]/12 px-2.5 py-1 text-[11px]"
            >
              <Sparkles className="h-3 w-3 text-[#E4CDAF]" />
              Title
            </button>
            <button
              type="button"
              onClick={handleUndo}
              className="inline-flex items-center gap-1 rounded-full hover:bg-[#F7F0E8]/12 px-2.5 py-1 text-[11px] text-[#D7A6AD]"
            >
              <RotateCcw className="h-3 w-3" />
              Undo
            </button>
            <button
              type="button"
              onClick={() => setResetConfirmOpen(true)}
              className="inline-flex items-center gap-1 rounded-full hover:bg-[#651C2B] px-2.5 py-1 text-[11px] text-[#D7A6AD]"
            >
              Reset
            </button>
          </div>
        </div>
      )}

      {/* ==================== PHOTO INSPECTOR & EDITOR MODAL ==================== */}
      <ModalShell
        open={Boolean(selectedImageId && imageDraft)}
        onClose={() => {
          setSelectedImageId(null);
          setImageDraft(null);
        }}
        title={editMode ? 'Edit photograph' : imageDraft?.caption || '2027 Vision Memory'}
        subtitle={
          editMode
            ? 'Replace image, adjust size, rotation, frame, tape, or caption.'
            : imageDraft?.note || undefined
        }
        maxWidth="xl"
      >
        {imageDraft && (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row gap-5 items-start">
              <div className="w-full sm:w-44 shrink-0 flex flex-col items-center gap-3">
                <div className="w-full bg-[#F4EBE0] rounded-xl p-4 flex items-center justify-center min-h-[175px]">
                  <div className="w-32">
                    <ScrapbookPhotoCard
                      image={imageDraft}
                      resolvedUrl={resolveVisionImageSrc(imageDraft.src, mediaMap)}
                      editMode={false}
                      responsive
                    />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setPickerState({
                      open: true,
                      title: 'Replace or upload photograph',
                      initialImage: { src: imageDraft.src, caption: imageDraft.caption },
                      onApply: ({ src, caption }) =>
                        setImageDraft((prev) =>
                          prev ? { ...prev, src, caption: prev.caption || caption } : prev,
                        ),
                    })
                  }
                  className="life-btn-secondary w-full !rounded-full justify-center"
                >
                  <ImageIcon className="h-3.5 w-3.5" />
                  Replace / Upload
                </button>
              </div>

              <div className="flex-1 w-full space-y-3">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[var(--text-secondary)]">Caption</span>
                  <input
                    value={imageDraft.caption}
                    onChange={(e) => setImageDraft({ ...imageDraft, caption: e.target.value })}
                    maxLength={80}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-3 py-2 text-sm text-[var(--text-primary)]"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[var(--text-secondary)]">Note</span>
                  <input
                    value={imageDraft.note || ''}
                    onChange={(e) => setImageDraft({ ...imageDraft, note: e.target.value })}
                    maxLength={180}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-3 py-2 text-xs text-[var(--text-primary)]"
                  />
                </label>

                <div className="grid grid-cols-3 gap-2">
                  <label className="block space-y-1">
                    <span className="text-[11px] text-[var(--text-muted)]">Frame</span>
                    <select
                      value={imageDraft.frameStyle || 'polaroid'}
                      onChange={(e) =>
                        setImageDraft({
                          ...imageDraft,
                          frameStyle: e.target.value as VisionBoardImageRef['frameStyle'],
                        })
                      }
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-2 py-1.5 text-xs text-[var(--text-primary)]"
                    >
                      <option value="polaroid">Polaroid</option>
                      <option value="torn">Torn paper</option>
                      <option value="editorial">Archival mat</option>
                      <option value="film">Film strip</option>
                      <option value="taped">Borderless</option>
                    </select>
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] text-[var(--text-muted)]">Tape</span>
                    <select
                      value={imageDraft.tapePosition || 'top'}
                      onChange={(e) =>
                        setImageDraft({
                          ...imageDraft,
                          tapePosition: e.target.value as VisionBoardImageRef['tapePosition'],
                        })
                      }
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-2 py-1.5 text-xs text-[var(--text-primary)]"
                    >
                      <option value="top">Top</option>
                      <option value="corners">Corners</option>
                      <option value="left">Left</option>
                      <option value="right">Right</option>
                      <option value="none">None</option>
                    </select>
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] text-[var(--text-muted)]">Shape</span>
                    <select
                      value={imageDraft.aspect || 'landscape'}
                      onChange={(e) =>
                        setImageDraft({
                          ...imageDraft,
                          aspect: e.target.value as VisionBoardImageRef['aspect'],
                        })
                      }
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-2 py-1.5 text-xs text-[var(--text-primary)]"
                    >
                      <option value="landscape">Landscape</option>
                      <option value="portrait">Portrait</option>
                      <option value="square">Square</option>
                      <option value="tall">Tall</option>
                    </select>
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <label className="block space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-[var(--text-muted)]">Size</span>
                      <span className="font-mono-num">{Math.round(imageDraft.width ?? 14)}%</span>
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={22}
                      step={0.5}
                      value={imageDraft.width ?? 14}
                      onChange={(e) => setImageDraft({ ...imageDraft, width: Number(e.target.value) })}
                      className="w-full accent-[#651C2B]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-[var(--text-muted)]">Tilt</span>
                      <span className="font-mono-num">{(imageDraft.rotation ?? 0).toFixed(1)}°</span>
                    </div>
                    <input
                      type="range"
                      min={-12}
                      max={12}
                      step={0.5}
                      value={imageDraft.rotation ?? 0}
                      onChange={(e) => setImageDraft({ ...imageDraft, rotation: Number(e.target.value) })}
                      className="w-full accent-[#651C2B]"
                    />
                  </label>
                </div>

                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                    <Layers className="h-3 w-3" /> Layer
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setImageDraft({ ...imageDraft, zIndex: Math.min(38, (imageDraft.zIndex ?? 22) + 2) })
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2 py-1 text-[11px]"
                  >
                    <ArrowUp className="h-3 w-3" /> Forward
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setImageDraft({ ...imageDraft, zIndex: Math.max(12, (imageDraft.zIndex ?? 22) - 2) })
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2 py-1 text-[11px]"
                  >
                    <ArrowDown className="h-3 w-3" /> Back
                  </button>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-[var(--border-subtle)]">
              {board.heroImages.length > 1 ? (
                <button
                  type="button"
                  onClick={() => handleRemoveImage(imageDraft.id)}
                  className="inline-flex items-center gap-1 text-xs text-[var(--text-muted)] hover:text-[#651C2B]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove
                </button>
              ) : (
                <span />
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedImageId(null);
                    setImageDraft(null);
                  }}
                  className="life-btn-secondary"
                >
                  Close
                </button>
                <button type="button" onClick={handleSaveImageDraft} className="life-btn-primary">
                  Save
                </button>
              </div>
            </div>
          </div>
        )}
      </ModalShell>

      {/* Central Title Supporting Line Modal */}
      <ModalShell
        open={textModalOpen}
        onClose={() => setTextModalOpen(false)}
        title="Central title line"
        subtitle="Edit the subtle supporting line beneath VISION BOARD 2027."
        maxWidth="sm"
      >
        <div className="space-y-4">
          <input
            value={board.mainAffirmation}
            onChange={(e) => setBoard({ ...board, mainAffirmation: e.target.value })}
            maxLength={140}
            placeholder="Dream boldly. Live fully. Become intentionally."
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-3 py-2 text-sm text-[var(--text-primary)]"
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setTextModalOpen(false)} className="life-btn-secondary">
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                void persistBoard(board, { mainAffirmation: board.mainAffirmation });
                setTextModalOpen(false);
                pushToast('Supporting line saved.', 'success');
              }}
              className="life-btn-primary"
            >
              Save
            </button>
          </div>
        </div>
      </ModalShell>

      <VisionImagePicker
        open={pickerState.open}
        title={pickerState.title}
        initialImage={pickerState.initialImage}
        mediaMap={mediaMap}
        onMediaAdded={handleMediaAdded}
        onClose={() => setPickerState((p) => ({ ...p, open: false }))}
        onSelect={pickerState.onApply}
      />

      <ConfirmDialog
        open={resetConfirmOpen}
        title="Reset collage layout?"
        description="Restores the balanced 12-photo 2027 composition around VISION BOARD 2027. Uploaded photos remain saved."
        confirmLabel="Reset layout"
        cancelLabel="Keep current"
        onConfirm={handleResetToDefault}
        onCancel={() => setResetConfirmOpen(false)}
      />
    </div>
  );
};
