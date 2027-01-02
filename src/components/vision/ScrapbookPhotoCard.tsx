import React, { useEffect, useState } from 'react';
import { Move, Pencil } from 'lucide-react';
import type { VisionBoardImageRef } from '../../db/schema';

interface ScrapbookPhotoCardProps {
  image: VisionBoardImageRef;
  resolvedUrl: string | null;
  editMode: boolean;
  isSelected?: boolean;
  isDragging?: boolean;
  responsive?: boolean;
  animateOpening?: boolean;
  openingIndex?: number;
  parallaxX?: number;
  parallaxY?: number;
  onPointerDown?: (e: React.PointerEvent<HTMLDivElement>) => void;
  onClick?: () => void;
}

const ASPECT_CLASS: Record<NonNullable<VisionBoardImageRef['aspect']>, string> = {
  portrait: 'aspect-[4/5]',
  landscape: 'aspect-[4/3]',
  square: 'aspect-square',
  tall: 'aspect-[3/4]',
};

const WashiTape: React.FC<{
  position: NonNullable<VisionBoardImageRef['tapePosition']>;
  variant?: 'champagne' | 'blush' | 'burgundy';
  animateOpening?: boolean;
}> = ({ position, variant = 'champagne', animateOpening = false }) => {
  if (position === 'none') return null;
  const cls =
    variant === 'blush'
      ? 'scrapbook-washi-blush'
      : variant === 'burgundy'
        ? 'scrapbook-washi-burgundy'
        : 'scrapbook-washi-champagne';
  const fadeCls = animateOpening ? 'vb-anim-fade' : '';
  const fadeStyle = animateOpening ? ({ '--vb-fade-delay': '1.05s' } as React.CSSProperties) : undefined;

  if (position === 'top') {
    return (
      <span
        aria-hidden="true"
        style={fadeStyle}
        className={`pointer-events-none absolute -top-2 left-1/2 -translate-x-1/2 -rotate-2 w-12 h-4 z-30 ${cls} ${fadeCls}`}
      />
    );
  }
  if (position === 'left') {
    return (
      <span
        aria-hidden="true"
        style={fadeStyle}
        className={`pointer-events-none absolute -top-1.5 -left-2.5 -rotate-[26deg] w-11 h-3.5 z-30 ${cls} ${fadeCls}`}
      />
    );
  }
  if (position === 'right') {
    return (
      <span
        aria-hidden="true"
        style={fadeStyle}
        className={`pointer-events-none absolute -top-1.5 -right-2.5 rotate-[24deg] w-11 h-3.5 z-30 ${cls} ${fadeCls}`}
      />
    );
  }
  return (
    <>
      <span
        aria-hidden="true"
        style={fadeStyle}
        className={`pointer-events-none absolute -top-1.5 -left-2.5 -rotate-[30deg] w-10 h-3.5 z-30 ${cls} ${fadeCls}`}
      />
      <span
        aria-hidden="true"
        style={fadeStyle}
        className={`pointer-events-none absolute -bottom-1.5 -right-2.5 -rotate-[28deg] w-10 h-3.5 z-30 ${cls} ${fadeCls}`}
      />
    </>
  );
};

export const ScrapbookPhotoCard: React.FC<ScrapbookPhotoCardProps> = ({
  image,
  resolvedUrl,
  editMode,
  isSelected = false,
  isDragging = false,
  responsive = false,
  animateOpening = false,
  openingIndex = 0,
  parallaxX = 0,
  parallaxY = 0,
  onPointerDown,
  onClick,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [resolvedUrl]);

  const frameStyle = image.frameStyle || 'polaroid';
  const tapePos = image.tapePosition || 'top';
  const aspect = image.aspect || 'landscape';
  const rotation = image.rotation ?? 0;

  const tapeVariant: 'champagne' | 'blush' | 'burgundy' =
    image.cluster === 'relationships' || image.cluster === 'creativity'
      ? 'blush'
      : image.cluster === 'lifestyle' || image.cluster === 'travel'
        ? 'champagne'
        : 'burgundy';

  const frameClasses =
    frameStyle === 'polaroid'
      ? 'bg-[#FCF8F2] p-1.5 pb-6 sm:p-2 sm:pb-7 rounded-[3px] scrapbook-paper-shadow'
      : frameStyle === 'editorial'
        ? 'bg-[#FBF6EE] p-1.5 border border-[#3B101B]/12 rounded-[2px] scrapbook-paper-shadow'
        : frameStyle === 'torn'
          ? 'bg-[#FAF4EC] p-1.5 scrapbook-paper-shadow'
          : frameStyle === 'film'
            ? 'bg-[#2B0C15] p-1.5 py-3 rounded-[3px] scrapbook-paper-shadow'
            : 'bg-transparent scrapbook-paper-shadow rounded-[2px]';

  const imgClip = frameStyle === 'torn' ? 'scrapbook-torn-edge' : '';

  // Gentle compass entry vector so each photo slides in from its natural outer edge
  const cx = (image.x ?? 50) + (image.width ?? 14) / 2;
  const cy = image.y ?? 50;
  const dx = cx < 35 ? -26 : cx > 65 ? 26 : 0;
  const dy = cy < 30 ? -24 : cy > 62 ? 24 : cx < 35 || cx > 65 ? 10 : 18;
  const drot = rotation >= 0 ? 3.5 : -3.5;
  const delaySec = (0.18 + openingIndex * 0.06).toFixed(2);

  const wPct = image.width ?? 14.5;
  // Cap width smoothly by svh on shorter desktop screens so EVERY bottom polaroid stays visible with zero scroll
  const widthExpr = `min(${wPct}%, ${(wPct * 1.48).toFixed(1)}svh)`;

  const wrapperStyle: React.CSSProperties = responsive
    ? ({
        transform: `rotate(${(rotation * 0.55).toFixed(1)}deg)`,
        '--vb-rot': `${(rotation * 0.55).toFixed(1)}deg`,
        '--vb-dx': `${dx * 0.5}px`,
        '--vb-dy': `${dy * 0.5}px`,
        '--vb-drot': `${drot}deg`,
        '--vb-delay': `${delaySec}s`,
      } as React.CSSProperties)
    : ({
        left: `${image.x ?? 10}%`,
        top: `${image.y ?? 10}%`,
        width: widthExpr,
        zIndex: isDragging ? 90 : isSelected ? 80 : image.zIndex ?? 20,
        transform: `translate3d(${parallaxX.toFixed(1)}px, ${parallaxY.toFixed(1)}px, 0) rotate(${rotation}deg)`,
        '--vb-rot': `${rotation}deg`,
        '--vb-dx': `${dx}px`,
        '--vb-dy': `${dy}px`,
        '--vb-drot': `${drot}deg`,
        '--vb-delay': `${delaySec}s`,
      } as React.CSSProperties);

  return (
    <div
      style={wrapperStyle}
      onPointerDown={onPointerDown}
      onClick={(e) => {
        if (!isDragging && onClick) {
          e.stopPropagation();
          onClick();
        }
      }}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if ((e.key === 'Enter' || e.key === ' ') && onClick) {
          e.preventDefault();
          onClick();
        }
      }}
      aria-label={image.caption || 'Vision board photograph'}
      className={`group select-none focus:outline-none ${
        animateOpening && !isDragging ? 'vb-anim-photo' : ''
      } ${responsive ? 'relative w-full' : 'absolute'} ${
        editMode
          ? isDragging
            ? 'cursor-grabbing'
            : 'cursor-grab'
          : 'cursor-pointer transition-[transform,box-shadow] duration-300 ease-out hover:!z-[65]'
      } ${
        isSelected && editMode
          ? 'ring-2 ring-[#651C2B] dark:ring-[#E4CDAF] ring-offset-2 ring-offset-[#F4EBE0]'
          : ''
      }`}
    >
      <div
        className={`relative transition-[transform,box-shadow] duration-300 ease-out ${
          !editMode ? 'group-hover:-translate-y-1 group-hover:scale-[1.035] group-hover:scrapbook-paper-shadow-hover' : ''
        } ${frameClasses}`}
      >
        <WashiTape position={tapePos} variant={tapeVariant} animateOpening={animateOpening} />

        {frameStyle === 'film' && (
          <>
            <div aria-hidden="true" className="absolute top-1 inset-x-2 flex justify-between px-1">
              {Array.from({ length: 5 }).map((_, i) => (
                <span key={i} className="w-2 h-1 rounded-[1px] bg-[#F4EBE0]/75" />
              ))}
            </div>
            <div aria-hidden="true" className="absolute bottom-1 inset-x-2 flex justify-between px-1">
              {Array.from({ length: 5 }).map((_, i) => (
                <span key={i} className="w-2 h-1 rounded-[1px] bg-[#F4EBE0]/75" />
              ))}
            </div>
          </>
        )}

        <div className={`relative w-full overflow-hidden bg-[#E5D7C8] ${ASPECT_CLASS[aspect]} ${imgClip}`}>
          {resolvedUrl && !imgFailed ? (
            <img
              src={resolvedUrl}
              alt={image.caption || 'Vision board photograph'}
              draggable={false}
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover scrapbook-photo-grade transition-transform duration-500 ease-out group-hover:scale-[1.04]"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-[#8E4655] text-xs font-handwriting px-2 text-center">
              {imgFailed ? 'Photo unavailable' : 'Add photo'}
            </div>
          )}

          {editMode && (
            <div className="pointer-events-none absolute top-1.5 right-1.5 flex items-center gap-1 rounded-full bg-[#3B101B]/85 px-2 py-1 text-[10px] text-[#F7F0E8]">
              <Move className="h-2.5 w-2.5" />
              <Pencil className="h-2.5 w-2.5" />
            </div>
          )}
        </div>

        {/* Dedicated, unobstructed, high-contrast caption on the polaroid frame lip */}
        {frameStyle === 'polaroid' && (
          <p
            style={
              animateOpening
                ? ({ '--vb-fade-delay': `${(0.95 + openingIndex * 0.035).toFixed(2)}s` } as React.CSSProperties)
                : undefined
            }
            className={`mt-1.5 px-1 text-center font-handwriting text-[13.5px] sm:text-[15px] leading-none text-[#3B101B] truncate ${
              animateOpening ? 'vb-anim-fade' : ''
            }`}
          >
            {image.caption || '2027 dream'}
          </p>
        )}

        {/* For non-polaroid prints, keep a clean hover caption strip inside the print frame */}
        {frameStyle !== 'polaroid' && !editMode && image.caption && (
          <div className="pointer-events-none absolute inset-x-1.5 bottom-1.5 bg-[#240911]/78 px-2.5 py-1.5 opacity-0 group-hover:opacity-100 transition-opacity duration-300 rounded-[2px]">
            <p className="font-handwriting text-[14px] leading-none text-[#F7F0E8] truncate">
              {image.caption}
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
