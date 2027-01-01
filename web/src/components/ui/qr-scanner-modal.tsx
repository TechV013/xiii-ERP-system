"use client";

import { useEffect, useRef, useState } from "react";
import { BrowserMultiFormatReader, type IScannerControls } from "@zxing/browser";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface QrScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onScanSuccess: (barcode: string) => void;
}

export function QrScannerModal({ isOpen, onClose, onScanSuccess }: QrScannerModalProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const controlsRef = useRef<IScannerControls | null>(null);
  const onCloseRef = useRef(onClose);
  const onScanSuccessRef = useRef(onScanSuccess);
  const handledRef = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);

  useEffect(() => {
    onCloseRef.current = onClose;
    onScanSuccessRef.current = onScanSuccess;
  }, [onClose, onScanSuccess]);

  const cameraSupported = typeof navigator === "undefined" || Boolean(navigator.mediaDevices?.getUserMedia);

  useEffect(() => {
    if (!isOpen || !cameraSupported) return;

    let cancelled = false;
    handledRef.current = false;
    const reader = new BrowserMultiFormatReader();

    const start = async () => {
      setError(null);
      setStarting(true);
      try {
        // Prefer rear camera on phones when available.
        const controls = await reader.decodeFromConstraints(
          {
            audio: false,
            video: {
              facingMode: { ideal: "environment" },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
          },
          videoRef.current!,
          (result) => {
            if (!result || cancelled || handledRef.current) return;
            const text = result.getText()?.trim();
            if (!text) return;
            handledRef.current = true;
            onScanSuccessRef.current(text);
            // Stop scanning after first successful read.
            controlsRef.current?.stop();
          },
        );
        if (cancelled) {
          controls.stop();
          return;
        }
        controlsRef.current = controls;
      } catch (e) {
        if (cancelled) return;
        const message = e instanceof Error ? e.message : "Could not access the camera.";
        // Common permission / device messages made friendlier.
        if (/permission|denied|notallowed/i.test(message)) {
          setError("Camera permission was denied. Allow camera access in your browser settings and try again.");
        } else if (/notfound|device|found/i.test(message) && /no|not/i.test(message)) {
          setError("No camera found on this device. You can still type or scan with a USB scanner.");
        } else if (/secure|https/i.test(message)) {
          setError("Camera access requires a secure connection (HTTPS) or localhost.");
        } else {
          setError(message || "Could not start the camera scanner.");
        }
      } finally {
        if (!cancelled) setStarting(false);
      }
    };

    void start();

    const video = videoRef.current;
    return () => {
      cancelled = true;
      controlsRef.current?.stop();
      controlsRef.current = null;
      // Ensure media tracks are released in browsers where stop() is not enough.
      const stream = video?.srcObject as MediaStream | null;
      stream?.getTracks().forEach((t) => t.stop());
      if (video) video.srcObject = null;
    };
  }, [isOpen, cameraSupported]);

  if (!isOpen) return null;

  return (
    <div
      className={cn("fixed inset-0 z-50 flex items-center justify-center p-4")}
      role="dialog"
      aria-modal="true"
      aria-label="Scan barcode"
    >
      <div className="absolute inset-0 bg-black/70" onClick={() => onCloseRef.current()} />
      <div className="relative w-full max-w-lg overflow-hidden rounded-xl border border-line/60 bg-paper shadow-xl">
        <div className="flex items-center justify-between border-b border-line/60 px-4 py-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-gold-deep">Camera scan</p>
            <h2 className="font-serif text-xl text-ink">Scan product barcode</h2>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => onCloseRef.current()}
            aria-label="Close scanner"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="relative bg-black">
          <video ref={videoRef} autoPlay playsInline muted className="h-[320px] w-full object-cover" />
          {/* guide frame */}
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="h-40 w-64 rounded-lg border-2 border-gold/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
          </div>
          {starting && cameraSupported ? (
            <div className="absolute inset-0 flex items-center justify-center bg-black/40 text-sm text-white">
              Starting camera…
            </div>
          ) : null}
        </div>

        <div className="space-y-3 px-4 py-4">
          {!cameraSupported ? (
            <p className="rounded-md border border-rust/30 bg-rust/5 px-3 py-2 text-sm text-rust">
              Camera access requires HTTPS or localhost. Open the app on your HTTPS deployment or localhost.
            </p>
          ) : error ? (
            <p className="rounded-md border border-rust/30 bg-rust/5 px-3 py-2 text-sm text-rust">{error}</p>
          ) : (
            <p className="text-sm text-muted">
              Point the camera at a product barcode or printed XIII QR label. It will be added to the cart automatically.
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => onCloseRef.current()}>
              Cancel
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
