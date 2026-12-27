import type { ComponentPropsWithoutRef, ReactNode } from 'react';

type AnchorProps = { href: string } & Omit<
  ComponentPropsWithoutRef<'a'>,
  'href' | 'className'
>;
type NativeButtonProps = { href?: undefined } & Omit<
  ComponentPropsWithoutRef<'button'>,
  'className'
>;

export type ButtonProps = {
  variant?: 'primary' | 'quiet' | 'danger';
  children?: ReactNode;
} & (AnchorProps | NativeButtonProps);

export function Button({ variant, ...props }: ButtonProps) {
  const className = `sig-button ${variant ? `sig-button--${variant} ` : ''}label`;
  return props.href === undefined ? (
    <button type="button" {...props} className={className} />
  ) : (
    <a {...props} className={className} />
  );
}
