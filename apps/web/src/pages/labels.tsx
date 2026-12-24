import { labelUrl } from '@itam/shared';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useGet } from '../api';
import type { AssetRow } from '../types';
import { Button, Loaded, Page, Problem, Tabs } from '../ui';
import { publicUrl } from './assets';

type Paper = 'sheet' | 'roll';
/** Ukuran kertas hanya bisa diatur lewat @page, jadi gayanya ikut pilihan. */
const pageStyle: Record<Paper, string> = {
  sheet: '@page { size: A4; margin: 10mm; }',
  roll: '@page { size: 60mm 30mm; margin: 0; }',
};

function useQr(text: string) {
  const [svg, setSvg] = useState('');
  useEffect(() => {
    let live = true;
    void QRCode.toString(text, { type: 'svg', margin: 0, errorCorrectionLevel: 'M' }).then((s) => {
      if (live) setSvg(s);
    });
    return () => {
      live = false;
    };
  }, [text]);
  return svg;
}

function Label({ asset, roll }: { asset: AssetRow; roll: boolean }) {
  const svg = useQr(labelUrl(publicUrl, asset.tag));
  return (
    <li
      className={`flex h-[30mm] w-[60mm] items-center gap-[2.5mm] overflow-hidden bg-white p-[3mm] text-black ${roll ? 'break-after-page border border-line print:border-0' : 'break-inside-avoid border border-dashed border-edge'}`}
    >
      {/* Isi SVG dibuat pustaka qrcode dari alamat kita sendiri. */}
      <div
        role="img"
        aria-label={`QR ${asset.tag}`}
        className="size-[24mm] shrink-0 [&>svg]:size-full"
        dangerouslySetInnerHTML={{ __html: svg }}
      />
      <div className="min-w-0 leading-tight">
        <p className="text-[8pt] font-semibold">BPR, Aset IT</p>
        <p className="text-[12pt] font-bold whitespace-nowrap">{asset.tag}</p>
        <p className="line-clamp-2 text-[8pt] break-words">{asset.name}</p>
      </div>
    </li>
  );
}

export function LabelsPage() {
  const [params] = useSearchParams();
  const ids = params.get('ids') ?? '';
  const query = useGet<AssetRow[]>(`/labels?ids=${ids}`, !!ids);
  const [paper, setPaper] = useState<Paper>('sheet');
  const local = /\/\/(localhost|127\.)/.test(publicUrl);
  const lan = /\/\/(10|192\.168|172\.(1[6-9]|2\d|3[01]))\./.test(publicUrl);
  return (
    <Page
      title="Cetak label"
      back={['/aset', 'daftar aset']}
      action={
        query.data && (
          <Button onClick={() => window.print()}>Cetak {query.data.length} label</Button>
        )
      }
    >
      <style>{pageStyle[paper]}</style>
      <div className="print:hidden">
        <Tabs
          label="Kertas"
          value={paper}
          onChange={setPaper}
          options={[
            ['sheet', 'Kertas stiker A4'],
            ['roll', 'Printer label 60 × 30 mm'],
          ]}
        />
        <p className="mb-5 text-soft">
          QR membuka <span className="break-all text-ink">{publicUrl}</span>. Di jendela cetak,
          pilih skala 100%.
        </p>
        {(local || lan) && (
          <div className="mb-5">
            <Problem
              error={
                new Error(
                  `Alamat ini ${local ? 'hanya bisa dibuka di komputer ini' : 'hanya berlaku di WiFi ini dan bisa berubah'}. Isi VITE_PUBLIC_URL di .env dengan alamat server sebelum mencetak label yang akan ditempel.`,
                )
              }
            />
          </div>
        )}
      </div>
      {!ids ? (
        <p>Pilih aset di daftar aset dulu, lalu tekan Cetak label.</p>
      ) : (
        <Loaded query={query}>
          {(rows) => (
            <ul
              className={
                paper === 'sheet' ? 'flex flex-wrap gap-[2mm]' : 'space-y-3 print:space-y-0'
              }
            >
              {rows.map((a) => (
                <Label key={a.id} asset={a} roll={paper === 'roll'} />
              ))}
            </ul>
          )}
        </Loaded>
      )}
    </Page>
  );
}
