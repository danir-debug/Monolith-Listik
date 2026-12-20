import { DEFAULT_TITLE_COLOR, sanitizeTitleColor } from '../lib/validation';

interface PlayerTitleBadgeProps {
  title?: string | null;
  titleColor?: string | null;
  size?: 'xs' | 'sm';
}

export function PlayerTitleBadge({
  title,
  titleColor,
  size = 'xs',
}: PlayerTitleBadgeProps) {
  const cleanTitle = (title ?? '').trim();
  if (!cleanTitle) return null;

  const color = sanitizeTitleColor(titleColor) || DEFAULT_TITLE_COLOR;
  const textSize = size === 'sm' ? 'text-[11px] px-2 py-0.5' : 'text-[10px] px-1.5 py-0.5';

  return (
    <span
      className={`inline-flex items-center font-mono font-semibold uppercase tracking-wider border leading-none whitespace-nowrap shrink-0 ${textSize}`}
      style={{
        color,
        borderColor: `${color}66`,
        backgroundColor: `${color}14`,
      }}
    >
      {cleanTitle}
    </span>
  );
}
