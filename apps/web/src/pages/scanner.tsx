import QrScanner from 'qr-scanner';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Button, inputClass } from '../ui';

/** Kamera ponsel, pemindai USB (mengetik lalu Enter), atau ketik kode sendiri. */
export function Scanner({ onScan, busy }: { onScan: (text: string) => void; busy: boolean }) {
  const [camera, setCamera] = useState(false);
  const [problem, setProblem] = useState('');
  const video = useRef<HTMLVideoElement>(null);
  const handler = useRef(onScan);
  useEffect(() => {
    handler.current = onScan;
  });

  useEffect(() => {
    if (!camera || !video.current) return;
    let last = { text: '', at: 0 };
    const scanner = new QrScanner(
      video.current,
      ({ data }) => {
        // Label yang sama terbaca berkali-kali selama masih di depan kamera.
        const now = Date.now();
        const repeat = data === last.text && now - last.at < 3000;
        last = { text: data, at: now };
        if (!repeat) handler.current(data);
      },
      {
        preferredCamera: 'environment',
        maxScansPerSecond: 8,
        highlightScanRegion: true,
        returnDetailedScanResult: true,
      },
    );
    let live = true;
    scanner.start().catch(() => {
      if (!live) return;
      setCamera(false);
      setProblem(
        window.isSecureContext
          ? 'Kamera tidak bisa dibuka. Izinkan akses kamera di browser, atau ketik kodenya.'
          : 'Browser hanya membuka kamera di alamat https. Untuk sekarang, ketik kodenya.',
      );
    });
    return () => {
      live = false;
      scanner.destroy();
    };
  }, [camera]);

  const typed = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const input = e.currentTarget.elements.namedItem('kode') as HTMLInputElement;
    if (input.value.trim()) onScan(input.value);
    input.value = '';
    input.focus();
  };
  return (
    <div className="space-y-4">
      {camera && (
        <video
          ref={video}
          muted
          playsInline
          aria-label="Gambar kamera"
          className="aspect-square w-full max-w-sm rounded-xl bg-ink object-cover"
        />
      )}
      <Button
        look={camera ? 'plain' : 'main'}
        className="w-full max-w-sm"
        onClick={() => {
          setProblem('');
          setCamera(!camera);
        }}
      >
        {camera ? 'Matikan kamera' : 'Pindai dengan kamera'}
      </Button>
      {problem && (
        <p role="alert" className="text-stop">
          {problem}
        </p>
      )}
      <form onSubmit={typed} className="flex max-w-sm items-end gap-2">
        <label className="min-w-0 flex-1">
          <span className="mb-1.5 block font-medium">Kode aset</span>
          <input
            name="kode"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            enterKeyHint="go"
            placeholder="Ketik atau pakai pemindai USB"
            className={inputClass}
          />
        </label>
        <Button type="submit" look="plain" disabled={busy}>
          Cari
        </Button>
      </form>
    </div>
  );
}
