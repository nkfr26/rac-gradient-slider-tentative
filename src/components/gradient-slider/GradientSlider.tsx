import React, {
  createContext,
  useContext,
  useRef,
  useCallback,
  forwardRef,
  type ForwardedRef,
  type ReactNode,
  type CSSProperties,
} from 'react';
import { useSlider, useSliderThumb } from '@react-aria/slider';
import { useFocusRing } from '@react-aria/focus';
import { useHover } from '@react-aria/interactions';
import { mergeProps } from '@react-aria/utils';
import { VisuallyHidden } from '@react-aria/visually-hidden';
import {
  useGradientSliderState,
  type GradientSliderState,
  type GradientSliderStateOptions,
} from './useGradientSliderState';
import type { ColorStop } from './types';

// ─────────────────────────────────────────────
// Context
// ─────────────────────────────────────────────

const GradientSliderStateCtx = createContext<GradientSliderState | null>(null);
const GradientSliderTrackRefCtx =
  createContext<React.RefObject<HTMLDivElement | null> | null>(null);

function useGradientCtx() {
  const ctx = useContext(GradientSliderStateCtx);
  if (!ctx) throw new Error('Must be inside <GradientSlider>');
  return ctx;
}

// ─────────────────────────────────────────────
// GradientSlider (root)
// ─────────────────────────────────────────────

export interface GradientSliderProps extends GradientSliderStateOptions {
  'aria-label'?: string;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
}

export const GradientSlider = forwardRef(function GradientSlider(
  props: GradientSliderProps,
  ref: ForwardedRef<HTMLDivElement>,
) {
  const { className, style, children, ...stateOptions } = props;
  const state = useGradientSliderState(stateOptions);
  const trackRef = useRef<HTMLDivElement>(null);

  const { groupProps } = useSlider(
    {
      'aria-label': props['aria-label'] ?? 'Gradient',
      minValue: 0,
      maxValue: 100,
    },
    state,
    trackRef,
  );

  return (
    <GradientSliderStateCtx.Provider value={state}>
      <GradientSliderTrackRefCtx.Provider value={trackRef}>
        <div
          {...groupProps}
          ref={ref}
          className={className}
          style={style}
          data-disabled={state.isDisabled || undefined}
        >
          {children}
        </div>
      </GradientSliderTrackRefCtx.Provider>
    </GradientSliderStateCtx.Provider>
  );
});

// ─────────────────────────────────────────────
// GradientSliderTrack
// ─────────────────────────────────────────────

export interface GradientSliderTrackProps {
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
  /**
   * ダブルクリックでストップを追加する際の上書き。
   * 省略時は state.addStop を直接呼ぶ。
   */
  onAddStop?: (position: number) => void;
}

export const GradientSliderTrack = forwardRef(function GradientSliderTrack(
  { className, style, children, onAddStop }: GradientSliderTrackProps,
  forwardedRef: ForwardedRef<HTMLDivElement>,
) {
  const state = useGradientCtx();
  const trackRefCtx = useContext(GradientSliderTrackRefCtx)!;

  // forwardedRef と context ref の両方を満たすコールバック ref
  const setRef = useCallback(
    (node: HTMLDivElement | null) => {
      (trackRefCtx as React.MutableRefObject<HTMLDivElement | null>).current = node;
      if (typeof forwardedRef === 'function') forwardedRef(node);
      else if (forwardedRef)
        (forwardedRef as React.MutableRefObject<HTMLDivElement | null>).current = node;
    },
    [trackRefCtx, forwardedRef],
  );

  const handleDoubleClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      const rect = e.currentTarget.getBoundingClientRect();
      const position = ((e.clientX - rect.left) / rect.width) * 100;
      const clamped = Math.max(0, Math.min(100, position));
      onAddStop ? onAddStop(clamped) : state.addStop(clamped);
    },
    [onAddStop, state],
  );

  return (
    <div
      ref={setRef}
      className={className}
      style={{
        position: 'relative',
        touchAction: 'none',          // useSlider が pointer 操作を管理
        backgroundImage: state.getGradientCSS(),
        ...style,
      }}
      onDoubleClick={handleDoubleClick}
    >
      {children}
    </div>
  );
});

// ─────────────────────────────────────────────
// GradientSliderThumb
// ─────────────────────────────────────────────

export interface GradientSliderThumbProps {
  /** sortedStops 内のインデックス */
  index: number;
  /** このサムが表すカラーストップ */
  stop: ColorStop;
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
  'aria-label'?: string;
  inputRef?: React.RefObject<HTMLInputElement | null>;
  onClick?: React.MouseEventHandler<HTMLDivElement>;
}

export const GradientSliderThumb = forwardRef(function GradientSliderThumb(
  {
    index,
    stop,
    className,
    style,
    children,
    inputRef: userInputRef,
    onClick,
    ...ariaProps
  }: GradientSliderThumbProps,
  ref: ForwardedRef<HTMLDivElement>,
) {
  const state = useGradientCtx();
  const trackRefCtx = useContext(GradientSliderTrackRefCtx)!;
  const defaultInputRef = useRef<HTMLInputElement>(null);
  const inputRef = userInputRef ?? defaultInputRef;

  const { thumbProps, inputProps, isDragging, isFocused, isDisabled } =
    useSliderThumb(
      {
        index,
        trackRef: trackRefCtx as React.RefObject<HTMLDivElement>,
        inputRef,
        'aria-label':
          ariaProps['aria-label'] ??
          `Color stop ${index + 1} at ${stop.position.toFixed(0)}%`,
      },
      state,
    );

  const { focusProps, isFocusVisible } = useFocusRing();
  const { hoverProps, isHovered } = useHover({});

  return (
    <div
      {...mergeProps(thumbProps, hoverProps, { onClick })}
      ref={ref}
      className={className}
      // thumbProps.style に left/top の % 位置が含まれる
      style={{ ...thumbProps.style, ...style }}
      data-dragging={isDragging || undefined}
      data-focused={isFocused || undefined}
      data-focus-visible={isFocusVisible || undefined}
      data-hovered={isHovered || undefined}
      data-disabled={isDisabled || undefined}
    >
      {/* アクセシビリティ用 hidden input */}
      <VisuallyHidden>
        <input ref={inputRef} {...mergeProps(inputProps, focusProps)} />
      </VisuallyHidden>
      {/* サムの見た目は children に委譲 */}
      {children}
    </div>
  );
});

// ─────────────────────────────────────────────
// 便利な再エクスポート
// ─────────────────────────────────────────────
export { useGradientCtx as useGradientSliderState };