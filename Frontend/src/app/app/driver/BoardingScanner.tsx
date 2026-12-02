"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import styles from "./driver.module.css";

export function BoardingScanner({ onScan }: { onScan: (code: string) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [message, setMessage] = useState("Starting camera…");
  const scan = useEffectEvent(onScan);

  useEffect(() => {
    const preview = videoRef.current;
    if (!preview) return;
    const video = preview;

    let stream: MediaStream | undefined;
    let timer: number | undefined;
    let closed = false;
    const stopCamera = () => stream?.getTracks().forEach((track) => track.stop());

    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setMessage("Camera access is unavailable. Enter the ride code below.");
        return;
      }

      try {
        const { default: decode } = await import("jsqr");
        if (closed) return;
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        });
        if (closed) {
          stopCamera();
          return;
        }

        video.srcObject = stream;
        await video.play();
        if (closed) return;
        setMessage("Point the camera at the passenger’s boarding pass.");

        const canvas = document.createElement("canvas");
        const context = canvas.getContext("2d", { willReadFrequently: true });
        if (!context) throw new Error("Canvas unavailable");
        timer = window.setInterval(() => {
          if (video.readyState < 2 || !video.videoWidth) return;
          canvas.width = Math.min(video.videoWidth, 640);
          canvas.height = Math.round(video.videoHeight * canvas.width / video.videoWidth);
          context.drawImage(video, 0, 0, canvas.width, canvas.height);
          const { data, width, height } = context.getImageData(0, 0, canvas.width, canvas.height);
          const result = decode(data, width, height);
          if (!result) return;
          if (!/^KECAS\|BKG-[A-Z0-9]+\|RIDE-[A-Z0-9]+$/i.test(result.data.trim())) {
            setMessage("This QR code is not a KeCaS boarding pass. Try another code.");
            return;
          }
          window.clearInterval(timer);
          stopCamera();
          scan(result.data.trim());
        }, 180);
      } catch {
        stopCamera();
        if (!closed) setMessage("Could not open the camera. Check camera permissions or enter the ride code below.");
      }
    }

    void start();
    return () => {
      closed = true;
      window.clearInterval(timer);
      stopCamera();
      video.srcObject = null;
    };
  }, []);

  return (
    <div className={styles.scanner}>
      <video ref={videoRef} className={styles.scannerPreview} playsInline muted aria-label="QR camera preview" />
      <p role="status">{message}</p>
    </div>
  );
}
