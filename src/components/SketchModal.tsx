import React, { useEffect, useRef, useState } from 'react';
import { Eraser, RotateCcw, X } from 'lucide-react';
import type { AttachmentItem } from '../utils/chatLogic';

interface SketchModalProps {
  open: boolean;
  onClose: () => void;
  onAttach: (attachment: AttachmentItem) => void;
}

const BRUSH_COLORS = ['#f4f4f5', '#8f75ff', '#60a5fa', '#f472b6', '#34d399'];

export const SketchModal: React.FC<SketchModalProps> = ({
  open,
  onClose,
  onAttach,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const hasInkRef = useRef(false);
  const [brushColor, setBrushColor] = useState(BRUSH_COLORS[0]);
  const [hasInk, setHasInk] = useState(false);

  const resetCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#101014';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    hasInkRef.current = false;
    setHasInk(false);
  };

  useEffect(() => {
    if (open) {
      resetCanvas();
    }
  }, [open]);

  if (!open) return null;

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    canvas.setPointerCapture(e.pointerId);
    const { x, y } = getPoint(e);
    drawingRef.current = true;
    hasInkRef.current = true;
    setHasInk(true);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = brushColor === '#101014' ? 14 : 4;
    ctx.strokeStyle = brushColor;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { x, y } = getPoint(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const handlePointerUp = () => {
    drawingRef.current = false;
  };

  const handleSave = () => {
    const canvas = canvasRef.current;
    if (!canvas || !hasInkRef.current) return;
    const dataUrl = canvas.toDataURL('image/png');
    onAttach({
      id: `sketch-${Date.now()}`,
      name: 'sketch.png',
      kind: 'sketch',
      mimeType: 'image/png',
      sizeBytes: Math.round((dataUrl.length * 3) / 4),
      dataUrl,
    });
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Draw a sketch"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-lg rounded-3xl border border-[var(--hush-line)] bg-[var(--hush-card)] p-5 shadow-2xl">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-display text-lg font-medium text-[var(--hush-ink)]">
            Draw a sketch
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sketch pad"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-[var(--hush-muted)] hover:bg-[var(--hush-btn)] hover:text-[var(--hush-ink)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <canvas
          ref={canvasRef}
          width={640}
          height={380}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="w-full touch-none rounded-2xl border border-[var(--hush-line)] bg-[#101014] cursor-crosshair"
        />

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {BRUSH_COLORS.map((color) => (
              <button
                key={color}
                type="button"
                aria-label={`Select color ${color}`}
                onClick={() => setBrushColor(color)}
                className={`h-8 w-8 rounded-full border-2 transition-transform ${
                  brushColor === color
                    ? 'scale-110 border-[var(--hush-accent)]'
                    : 'border-transparent'
                }`}
                style={{ backgroundColor: color }}
              />
            ))}
            <button
              type="button"
              aria-label="Eraser"
              onClick={() => setBrushColor('#101014')}
              className={`flex h-9 w-9 items-center justify-center rounded-xl border ${
                brushColor === '#101014'
                  ? 'border-[var(--hush-accent)] bg-[var(--hush-btn)] text-[var(--hush-ink)]'
                  : 'border-[var(--hush-line)] text-[var(--hush-muted)]'
              }`}
            >
              <Eraser className="h-4 w-4" />
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={resetCanvas}
              className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--hush-line)] px-3 py-1.5 text-sm text-[var(--hush-ink)] hover:bg-[var(--hush-btn)]"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Clear</span>
            </button>
            <button
              type="button"
              disabled={!hasInk}
              onClick={handleSave}
              className="min-h-[40px] rounded-xl bg-[var(--hush-accent)] px-4 py-1.5 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-40"
            >
              Attach sketch
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
