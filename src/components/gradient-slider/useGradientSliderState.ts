import { useMemo, useRef, useCallback } from 'react';
import { useSliderState } from '@react-stately/slider';
import { useNumberFormatter } from '@react-aria/i18n';
import { interpolate, formatHex } from 'culori';
import type { SliderState } from '@react-stately/slider';
import type { ColorStop, GradientColorSpace } from './types';

export interface GradientSliderStateOptions {
  stops: ColorStop[];
  onChange: (stops: ColorStop[]) => void;
  onChangeEnd?: (stops: ColorStop[]) => void;
  colorSpace?: GradientColorSpace;
  /** ストップの最小数。これ以下では removeStop が何もしない */
  minStops?: number;
  isDisabled?: boolean;
}

export interface GradientSliderState extends SliderState {
  /** position 昇順でソートされたストップ */
  readonly sortedStops: ColorStop[];
  /** 任意の位置 (0–100) にストップを追加し、culori で補完色を計算する */
  addStop(position: number): void;
  /** id を指定してストップを削除する */
  removeStop(id: string): void;
  /** id を指定して色だけ更新する（カラーピッカーからの呼び出し用） */
  updateStopColor(id: string, hex: string): void;
  /** 位置 (0–100) における補完色を hex で返す */
  getInterpolatedColorAt(position: number): string;
  /**
   * oklab / oklch の場合は culori で多数のサンプルを生成して
   * 疑似的に知覚的補完のグラデーション CSS を返す
   */
  getGradientCSS(direction?: string): string;
  /** 現在使用中のカラースペース */
  readonly colorSpace: GradientColorSpace;
}

export function useGradientSliderState({
  stops,
  onChange,
  onChangeEnd,
  colorSpace = 'oklch',
  minStops = 2,
  isDisabled = false,
}: GradientSliderStateOptions): GradientSliderState {

  // ── 1. ストップをソート ──────────────────────────────────────────
  const sortedStops = useMemo(
    () => [...stops].sort((a, b) => a.position - b.position),
    [stops],
  );

  // コールバック内で最新値を参照するための ref
  const stopsRef = useRef(stops);
  stopsRef.current = stops;

  // ソート済み id 配列（値→stopのマッピングに使う）
  const sortedIdsRef = useRef<string[]>([]);
  sortedIdsRef.current = sortedStops.map(s => s.id);

  // ── 2. useSliderState（positions を number[] として渡す）──────────
  const numberFormatter = useNumberFormatter({
    style: 'decimal',
    maximumFractionDigits: 1,
  });

  const sliderState = useSliderState({
    minValue: 0,
    maxValue: 100,
    step: 0.1,
    numberFormatter,
    isDisabled,
    // controlled: sortedStops の positions がそのまま values になる
    value: sortedStops.map(s => s.position),
    onChange(values: number[]) {
      // values[i] は sortedIds[i] のストップの新しい position
      const newStops = stopsRef.current.map(stop => {
        const idx = sortedIdsRef.current.indexOf(stop.id);
        return idx === -1 ? stop : { ...stop, position: values[idx] };
      });
      onChange(newStops);
    },
    onChangeEnd: onChangeEnd
      ? (values: number[]) => {
          const newStops = stopsRef.current.map(stop => {
            const idx = sortedIdsRef.current.indexOf(stop.id);
            return idx === -1 ? stop : { ...stop, position: values[idx] };
          });
          onChangeEnd(newStops);
        }
      : undefined,
  });

  // ── 3. culori ユーティリティ ──────────────────────────────────────

  /**
   * 2つの隣接ストップの間で culori を使って補完する。
   * colorSpace が 'srgb' のときは単純な線形補完。
   */
  const getInterpolatedColorAt = useCallback(
    (position: number): string => {
      const sorted = sortedStops;
      if (sorted.length === 0) return '#000000';
      if (sorted.length === 1) return sorted[0].hex;
      if (position <= sorted[0].position) return sorted[0].hex;
      if (position >= sorted[sorted.length - 1].position)
        return sorted[sorted.length - 1].hex;

      // 隣接する2つのストップを探す
      let i = sorted.length - 2;
      while (i > 0 && sorted[i].position > position) i--;

      const left = sorted[i];
      const right = sorted[i + 1];
      if (left.position === right.position) return left.hex;

      const t = (position - left.position) / (right.position - left.position);
      const fn = interpolate([left.hex, right.hex], colorSpace as any);
      return formatHex(fn(t)) ?? left.hex;
    },
    [sortedStops, colorSpace],
  );

  /**
   * グラデーション CSS を生成する。
   * - srgb: CSS ネイティブに委ねる（実際のブラウザ補完）
   * - oklch / oklab: culori でサンプリングして多数のカラーストップを生成
   */
  const getGradientCSS = useCallback(
    (direction = 'to right'): string => {
      const sorted = sortedStops;
      if (sorted.length === 0) return 'transparent';
      if (sorted.length === 1)
        return `linear-gradient(${direction}, ${sorted[0].hex})`;

      if (colorSpace === 'srgb') {
        const s = sorted.map(s => `${s.hex} ${s.position}%`).join(', ');
        return `linear-gradient(${direction}, ${s})`;
      }

      // oklch / oklab: 区間ごとに culori でサンプリング
      const cssStops: string[] = [];
      for (let i = 0; i < sorted.length - 1; i++) {
        const left = sorted[i];
        const right = sorted[i + 1];
        const span = right.position - left.position;
        // 4% ごとに1サンプル（最低2）
        const n = Math.max(2, Math.ceil(span / 4));
        const fn = interpolate([left.hex, right.hex], colorSpace as any);

        for (let j = 0; j <= n; j++) {
          const t = j / n;
          const pos = (left.position + t * span).toFixed(2);
          const color = formatHex(fn(t)) ?? left.hex;
          cssStops.push(`${color} ${pos}%`);
        }
      }
      return `linear-gradient(${direction}, ${cssStops.join(', ')})`;
    },
    [sortedStops, colorSpace],
  );

  // ── 4. ストップの追加 / 削除 / 色更新 ────────────────────────────

  const addStop = useCallback(
    (position: number) => {
      const pos = Math.max(0, Math.min(100, position));
      const hex = getInterpolatedColorAt(pos);
      const newStop: ColorStop = {
        id: crypto.randomUUID(),
        hex,
        position: pos,
      };
      onChange([...stopsRef.current, newStop]);
    },
    [getInterpolatedColorAt, onChange],
  );

  const removeStop = useCallback(
    (id: string) => {
      if (stopsRef.current.length <= minStops) return;
      onChange(stopsRef.current.filter(s => s.id !== id));
    },
    [onChange, minStops],
  );

  const updateStopColor = useCallback(
    (id: string, hex: string) => {
      onChange(stopsRef.current.map(s => (s.id === id ? { ...s, hex } : s)));
    },
    [onChange],
  );

  // ── 5. 返却 ───────────────────────────────────────────────────────
  return {
    ...sliderState,
    sortedStops,
    addStop,
    removeStop,
    updateStopColor,
    getInterpolatedColorAt,
    getGradientCSS,
    colorSpace,
  };
}