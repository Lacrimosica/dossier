"use client";

import { Signature } from "lucide-react";
import { Dialog } from "radix-ui";
import { useRef, useState, type PointerEvent } from "react";

import { useTrackSave } from "@/components/save-tracker";
import { toast } from "@/components/toast";
import { Button, buttonClassName } from "@/components/ui/button";
import { inkBounds, inkOnly, SIGNATURE_HEIGHT, SIGNATURE_MAX_LENGTH, SIGNATURE_WIDTH } from "@/lib/signature";

import { removeSignature, saveSignature } from "./actions";

/** The pad's drawing surface in canvas pixels: wider than the stored signature, which is cropped and scaled down to fit. */
const PAD = { width: 900, height: 300 };

/**
 * The signature for resume footers: drawn on a pad with a mouse, finger or
 * pen, or uploaded as a photo or scan, whose paper is made transparent.
 * Either way it's done on this device and stored as a cropped PNG.
 */
export function SignatureField({ signature, onChange }: { signature: string | null; onChange: (signature: string | null) => void }) {
  const track = useTrackSave();
  const fileInput = useRef<HTMLInputElement>(null);
  const [drawing, setDrawing] = useState(false);

  async function keep(src: string | null) {
    if (!src) return toast("There's no signature in that image. Try one with dark ink on light paper.");
    if (src.length > SIGNATURE_MAX_LENGTH) return toast("That signature is too big. Try a smaller image.");
    const result = await track(saveSignature({ src }));
    if (!result.ok) return toast(result.error);
    onChange(src);
    setDrawing(false);
  }

  async function upload(file: File) {
    const image = new Image();
    image.src = URL.createObjectURL(file);
    try {
      await image.decode();
    } catch {
      return toast("That file isn't an image this browser can open. Try a PNG or JPEG.");
    } finally {
      URL.revokeObjectURL(image.src);
    }
    const canvas = document.createElement("canvas");
    // Scaled down first, so a phone photo doesn't mean cleaning up millions of pixels.
    const scale = Math.min(1, (SIGNATURE_WIDTH * 2) / image.naturalWidth);
    canvas.width = Math.round(image.naturalWidth * scale);
    canvas.height = Math.round(image.naturalHeight * scale);
    const context = canvas.getContext("2d");
    if (!context) return;
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
    inkOnly(pixels.data);
    context.putImageData(pixels, 0, 0);
    await keep(cropped(canvas));
  }

  async function remove() {
    const before = signature;
    onChange(null);
    const result = await track(removeSignature({}));
    if (!result.ok) {
      onChange(before);
      return toast(result.error);
    }
    toast("Removed your signature.", {
      action: {
        label: "Undo",
        onClick: async () => {
          if (!before) return;
          const restored = await track(saveSignature({ src: before }));
          if (!restored.ok) return toast(restored.error);
          onChange(before);
        },
      },
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-4">
      {/* White behind it, as resumes print it, in dark mode too. */}
      <div className="flex h-16 w-48 flex-none items-center justify-center rounded-control border border-line-field bg-white p-2 text-faint" data-private="solid">
        {signature ? (
          // eslint-disable-next-line @next/next/no-img-element -- a data URL: there's nothing for next/image to optimise.
          <img src={signature} alt="Your signature" className="max-h-full max-w-full object-contain" />
        ) : (
          <Signature aria-hidden className="size-6" />
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" size="sm" onClick={() => setDrawing(true)}>
          {signature ? "Draw again" : "Draw signature"}
        </Button>
        <Button variant="secondary" size="sm" onClick={() => fileInput.current?.click()}>
          Upload image
        </Button>
        {signature && (
          <Button variant="danger-text" size="sm" className="ms-1" onClick={() => void remove()}>
            Remove
          </Button>
        )}
        <input
          ref={fileInput}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          aria-label="Upload a signature image"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void upload(file);
          }}
        />
      </div>
      {drawing && <SignaturePad onCancel={() => setDrawing(false)} onUse={keep} />}
    </div>
  );
}

/** The canvas cropped to its ink and scaled to fit the stored size, as a PNG data URL; null when it's blank. */
function cropped(canvas: HTMLCanvasElement): string | null {
  const context = canvas.getContext("2d");
  if (!context) return null;
  const box = inkBounds(context.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width);
  if (!box) return null;
  const margin = 4;
  const scale = Math.min(1, SIGNATURE_WIDTH / (box.width + margin * 2), SIGNATURE_HEIGHT / (box.height + margin * 2));
  const out = document.createElement("canvas");
  out.width = Math.round((box.width + margin * 2) * scale);
  out.height = Math.round((box.height + margin * 2) * scale);
  out.getContext("2d")?.drawImage(canvas, box.x - margin, box.y - margin, box.width + margin * 2, box.height + margin * 2, 0, 0, out.width, out.height);
  return out.toDataURL("image/png");
}

/** A pad to sign on with a mouse, finger or pen, in dark ink on nothing. */
function SignaturePad({ onCancel, onUse }: { onCancel: () => void; onUse: (src: string | null) => Promise<void> }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const last = useRef<{ pointer: number; x: number; y: number } | null>(null);
  const [empty, setEmpty] = useState(true);
  const [saving, setSaving] = useState(false);

  const point = (event: PointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: ((event.clientX - rect.left) / rect.width) * PAD.width, y: ((event.clientY - rect.top) / rect.height) * PAD.height };
  };

  function onPointerDown(event: PointerEvent<HTMLCanvasElement>) {
    event.currentTarget.setPointerCapture(event.pointerId);
    last.current = { pointer: event.pointerId, ...point(event) };
    onPointerMove(event);
  }

  function onPointerMove(event: PointerEvent<HTMLCanvasElement>) {
    const from = last.current;
    const context = canvas.current?.getContext("2d");
    if (!from || from.pointer !== event.pointerId || !context) return;
    const to = point(event);
    context.strokeStyle = "#1a1a2e";
    context.lineCap = "round";
    context.lineJoin = "round";
    // A pen presses harder for a thicker line; a mouse reports 0.5.
    context.lineWidth = 3 + 4 * (event.pressure || 0.5);
    context.beginPath();
    context.moveTo(from.x, from.y);
    context.lineTo(to.x + 0.01, to.y);
    context.stroke();
    last.current = { pointer: event.pointerId, ...to };
    setEmpty(false);
  }

  function clear() {
    canvas.current?.getContext("2d")?.clearRect(0, 0, PAD.width, PAD.height);
    setEmpty(true);
  }

  async function sign() {
    if (!canvas.current) return;
    setSaving(true);
    await onUse(cropped(canvas.current));
    setSaving(false);
  }

  return (
    <Dialog.Root open onOpenChange={(open) => !open && onCancel()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/40" />
        <Dialog.Content className="fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100vh-32px)] w-[min(560px,calc(100vw-32px))] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 overflow-y-auto rounded-dialog border border-line-popover bg-card p-6 shadow-menu">
          <Dialog.Title className="font-serif text-[22px] leading-tight">Draw your signature</Dialog.Title>
          <Dialog.Description className="text-sm text-muted">
            Sign with your mouse, finger or a pen. It stays on this device and only appears on resumes whose footer shows it.
          </Dialog.Description>
          <canvas
            ref={canvas}
            width={PAD.width}
            height={PAD.height}
            aria-label="Signature pad"
            className="aspect-3/1 w-full cursor-crosshair touch-none rounded-control border border-line-field bg-white"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={() => (last.current = null)}
            onPointerCancel={() => (last.current = null)}
          />
          <div className="flex items-center justify-between gap-2">
            <Button variant="text" size="sm" disabled={empty} onClick={clear}>
              Clear
            </Button>
            <div className="flex gap-2">
              <Dialog.Close className={buttonClassName("secondary", "sm")}>Cancel</Dialog.Close>
              <Button size="sm" disabled={empty || saving} onClick={() => void sign()}>
                {saving ? "Saving…" : "Use signature"}
              </Button>
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
