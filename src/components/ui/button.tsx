import { ButtonHTMLAttributes, forwardRef } from 'react';
import { cn } from '../../lib/cn';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'soft';
type Size = 'sm' | 'md' | 'icon' | 'icon-sm';

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-primary text-primary-foreground hover:bg-primary/90',
  secondary: 'border border-input/70 bg-card hover:bg-muted',
  ghost: 'text-muted-foreground hover:bg-muted hover:text-foreground',
  danger: 'bg-danger text-danger-foreground hover:bg-danger/90',
  soft: 'bg-accent text-accent-foreground hover:bg-accent/70',
};

// スマホでは指で押しやすい大きさ（44px前後）にする
const SIZES: Record<Size, string> = {
  sm: 'h-10 px-3 text-sm md:h-8',
  md: 'h-11 px-4 text-sm md:h-9',
  icon: 'h-11 w-11 md:h-9 md:w-9',
  'icon-sm': 'h-10 w-10 md:h-8 md:w-8',
};

export const buttonClass = (variant: Variant = 'secondary', size: Size = 'md', className?: string): string =>
  cn(
    'inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg font-medium transition-colors disabled:pointer-events-none disabled:opacity-50 [&_svg]:h-4 [&_svg]:w-4 [&_svg]:shrink-0',
    VARIANTS[variant],
    SIZES[size],
    className
  );

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant, size, className, type = 'button', ...props }, ref) => (
    <button ref={ref} type={type} className={buttonClass(variant, size, className)} {...props} />
  )
);
Button.displayName = 'Button';
