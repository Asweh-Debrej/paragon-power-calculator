import type { ButtonHTMLAttributes, KeyboardEvent, ReactNode, Ref } from 'react';
import { Glyph, type GlyphName } from './glyphs';

export type BtnVariant = 'primary' | 'secondary' | 'quiet' | 'accent' | 'danger';

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: BtnVariant;
  size?: 'sm' | 'md' | 'lg';
  /** Leading glyph. */
  icon?: GlyphName;
  /** Square button showing only the glyph; give it an aria-label. */
  iconOnly?: boolean;
  ref?: Ref<HTMLButtonElement>;
  children?: ReactNode;
}

const releasePress = (e: { currentTarget: HTMLButtonElement }) => {
  delete e.currentTarget.dataset.pressed;
};

/**
 * The pressable signature: a solid face above a darker base (the face's own lower shadow). The
 * button box (and so the hit area) never moves; on press the face travels down and the base
 * collapses with it, so only the lower edge disappears and adjacent layout stays still.
 * Space shows the press through :active; Enter, which activates on keydown, gets the same cue.
 */
export function Btn({
  variant = 'secondary',
  size = 'md',
  icon,
  iconOnly,
  className,
  children,
  type = 'button',
  onKeyDown,
  onKeyUp,
  onBlur,
  ref,
  ...rest
}: Props) {
  const cls = ['btn', `btn--${variant}`, size !== 'md' && `btn--${size}`, iconOnly && 'btn--icon', className]
    .filter(Boolean)
    .join(' ');
  return (
    <button
      ref={ref}
      type={type}
      className={cls}
      onKeyDown={(e: KeyboardEvent<HTMLButtonElement>) => {
        if (e.key === 'Enter' && !e.repeat) e.currentTarget.dataset.pressed = 'true';
        onKeyDown?.(e);
      }}
      onKeyUp={(e) => {
        releasePress(e);
        onKeyUp?.(e);
      }}
      onBlur={(e) => {
        releasePress(e);
        onBlur?.(e);
      }}
      {...rest}
    >
      <span className="btn__face">
        {icon && <Glyph name={icon} />}
        {children}
      </span>
    </button>
  );
}
