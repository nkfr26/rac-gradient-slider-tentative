import { useState } from 'react';
import {
  GradientSlider,
  GradientSliderTrack,
  GradientSliderThumb,
} from './GradientSlider';
import type { ColorStop } from './types';

export function GradientEditor() {
  const [stops, setStops] = useState<ColorStop[]>([
    { id: '1', hex: '#c026d3', position: 0 },
    { id: '2', hex: '#2563eb', position: 50 },
    { id: '3', hex: '#16a34a', position: 100 },
  ]);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  return (
    <div>
      <GradientSlider
        stops={stops}
        onChange={setStops}
        colorSpace="oklab"
        aria-label="Gradient editor"
        style={{ padding: '40px 0' }}
      >
        <GradientSliderTrack
          style={{ height: 24, borderRadius: 12 }}
          // ダブルクリックでストップ追加（補完色自動計算）
        >
          {stops
            .slice()
            .sort((a, b) => a.position - b.position)
            .map((stop, index) => (
              <GradientSliderThumb
                key={stop.id}
                index={index}
                stop={stop}
                style={{ width: 20, height: 20, marginTop: -22 }}
                onClick={() => setSelectedId(stop.id)}
              >
                {/* サムの見た目：stop.hex で色付き丸 */}
                <div
                  style={{
                    width: 20,
                    height: 20,
                    borderRadius: '50%',
                    background: stop.hex,
                    border: selectedId === stop.id
                      ? '2px solid white'
                      : '2px solid rgba(0,0,0,0.2)',
                    boxSizing: 'border-box',
                  }}
                />
              </GradientSliderThumb>
            ))}
        </GradientSliderTrack>
      </GradientSlider>

      {/* 選択中ストップのカラーピッカー＆削除ボタン */}
      {selectedId && (
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 8 }}>
          <input
            type="color"
            value={stops.find(s => s.id === selectedId)?.hex ?? '#000000'}
            onChange={e => {
              setStops(prev =>
                prev.map(s =>
                  s.id === selectedId ? { ...s, hex: e.target.value } : s
                )
              );
            }}
          />
          <button
            disabled={stops.length <= 2}
            onClick={() => {
              if (stops.length <= 2) return;
              setStops(prev => prev.filter(s => s.id !== selectedId));
              setSelectedId(null);
            }}
            style={{
              padding: '4px 10px',
              cursor: stops.length <= 2 ? 'not-allowed' : 'pointer',
              opacity: stops.length <= 2 ? 0.4 : 1,
            }}
          >
            ✕
          </button>
        </div>
      )}
    </div>
  );
}