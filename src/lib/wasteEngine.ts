import JSZip from 'jszip';
import { DEFAULT_WASTE_FILENAME, WB64 } from '../data/embeddedAssets';
import {
  NS,
  cellMap,
  ct,
  escXml,
  getSheets,
  norm,
  pd,
  putCell,
  sstOf,
} from './soEngine';

export interface WasteItem {
  row: number;
  name: string;
  code: string;
  unit: string;
}

export interface WastePhoto {
  buf: Uint8Array;
  url: string;
}

export interface WasteEntry {
  q: string;
  k: string;
  p: WastePhoto[];
}

export interface WasteTemplate {
  buf: ArrayBuffer;
  rp: string;
  lp: string;
  items: WasteItem[];
  name: string;
}

export type WasteStateMap = Record<number, WasteEntry>;

export async function loadEmbeddedWasteTemplate(): Promise<WasteTemplate> {
  const bytes = Uint8Array.from(atob(WB64), (c) => c.charCodeAt(0));
  return parseWasteBuffer(bytes.buffer, DEFAULT_WASTE_FILENAME);
}

export async function parseWasteBuffer(
  buf: ArrayBuffer,
  name: string
): Promise<WasteTemplate> {
  const zip = await JSZip.loadAsync(buf);
  const sh = await getSheets(zip);
  const rp = sh.find((s) => s.name === 'Report');
  const lp = sh.find((s) => s.name === 'Lampiran');
  if (!rp || !lp) {
    throw new Error('Sheet “Report” atau “Lampiran” tidak ditemukan.');
  }

  const sf = zip.file('xl/sharedStrings.xml');
  const sst = sf ? sstOf(pd(await sf.async('string'))) : [];
  const rpFile = zip.file(rp.path);
  if (!rpFile) throw new Error('Worksheet Report tidak ditemukan.');

  const doc = pd(await rpFile.async('string'));
  const items: WasteItem[] = [];

  for (const r of Array.from(doc.getElementsByTagNameNS(NS, 'row'))) {
    const m = cellMap(r);
    if (!m.A || Number.isNaN(parseFloat(ct(m.A, sst)))) continue;
    const nm = ct(m.B, sst);
    if (!norm(nm)) continue;
    items.push({
      row: +(r.getAttribute('r') || '0'),
      name: nm.trim(),
      code: ct(m.C, sst),
      unit: ct(m.D, sst),
    });
  }

  if (!items.length) {
    throw new Error('Daftar item tidak ditemukan di sheet Report.');
  }

  return { buf, rp: rp.path, lp: lp.path, items, name };
}

export async function shrinkImage(file: File): Promise<WastePhoto> {
  let bm: ImageBitmap | HTMLImageElement;
  let objectUrlToRevoke: string | null = null;
  try {
    bm = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    objectUrlToRevoke = URL.createObjectURL(file);
    bm = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = objectUrlToRevoke!;
    });
  }

  const w0 = 'naturalWidth' in bm ? bm.naturalWidth : bm.width;
  const h0 = 'naturalHeight' in bm ? bm.naturalHeight : bm.height;
  const scale = Math.min(1, 1280 / Math.max(w0, h0));

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w0 * scale);
  canvas.height = Math.round(h0 * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas tidak tersedia.');

  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bm, 0, 0, canvas.width, canvas.height);

  if (objectUrlToRevoke) URL.revokeObjectURL(objectUrlToRevoke);
  if ('close' in bm && typeof bm.close === 'function') bm.close();

  const url = canvas.toDataURL('image/jpeg', 0.82);
  const b64 = url.split(',')[1];
  const buf = Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0));
  return { buf, url };
}

function putInlineString(
  doc: Document,
  row: Element,
  col: string,
  txt: string
) {
  putCell(doc, row, col, null, null, null);
  if (!txt) return;
  const ref = col + (row.getAttribute('r') || '');
  const c = Array.from(row.children).find((x) => x.getAttribute('r') === ref);
  if (!c) return;
  const is = doc.createElementNS(NS, 'is');
  const t = doc.createElementNS(NS, 't');
  t.setAttributeNS(
    'http://www.w3.org/XML/1998/namespace',
    'xml:space',
    'preserve'
  );
  t.textContent = txt;
  is.appendChild(t);
  c.appendChild(is);
  c.setAttribute('t', 'inlineStr');
}

export async function makeWasteFile(
  wasteTemplate: WasteTemplate,
  wasteState: WasteStateMap
): Promise<Blob> {
  const zip = await JSZip.loadAsync(wasteTemplate.buf);
  const origFile = zip.file.bind(zip);
  const zf = (p: string, d: string | Uint8Array) =>
    origFile(p, d, { createFolders: false });

  const XH = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n';
  const rd = async (p: string, fn: (s: string) => string) => {
    const f = zip.file(p);
    if (f) zf(p, fn(await f.async('string')));
  };

  const rpFile = zip.file(wasteTemplate.rp);
  if (!rpFile) throw new Error('Sheet Report tidak ditemukan.');

  const doc = pd(await rpFile.async('string'));
  const rows: Record<string, Element> = {};
  Array.from(doc.getElementsByTagNameNS(NS, 'row')).forEach((r) => {
    const num = r.getAttribute('r');
    if (num) rows[num] = r;
  });

  wasteTemplate.items.forEach((it, i) => {
    const s = wasteState[i] || { q: '', k: '', p: [] };
    const row = rows[String(it.row)];
    if (!row) return;
    const q = parseFloat(String(s.q || '').replace(',', '.'));
    const k = (s.k || '').trim().toUpperCase();

    putCell(doc, row, 'F', Number.isNaN(q) ? null : q, null, null);
    putInlineString(doc, row, 'I', k);

    ['F', 'I'].forEach((cl) => {
      const c = Array.from(row.children).find(
        (x) => x.getAttribute('r') === cl + it.row
      );
      if (c) c.setAttribute('s', '13');
    });

    const j = Array.from(row.children).find(
      (x) => x.getAttribute('r') === 'J' + it.row
    );
    const v = j && j.getElementsByTagNameNS(NS, 'v')[0];
    if (j && v) {
      j.setAttribute('t', 'str');
      v.textContent = (it.name + '-' + k).toUpperCase();
    }
  });

  zf(wasteTemplate.rp, new XMLSerializer().serializeToString(doc));

  const used = wasteTemplate.items
    .map((it, i) => [it, wasteState[i]] as const)
    .filter((x): x is readonly [WasteItem, WasteEntry] => !!x[1] && x[1].p.length > 0);

  const media: Uint8Array[] = [];
  const mg = ['D4:E4'];
  let N = 0;
  let rx = '';

  used.forEach(([it, s], n) => {
    const r = 5 + n;
    const two = s.p.length > 1;
    const ids = s.p.map((p) => {
      media.push(p.buf);
      return ++N;
    });
    const ds = two ? 26 : n ? 32 : 36;
    const es = two ? 27 : n ? 33 : 36;
    const pic = (col: string, sty: number, id: number) =>
      `<c r="${col}${r}" s="${sty}" t="e" vm="${id}"><v>#VALUE!</v></c>`;

    rx +=
      `<row r="${r}" spans="2:6" ht="${n ? 132 : 136.5}" customHeight="1" x14ac:dyDescent="0.35">` +
      `<c r="B${r}" s="13"><v>${n + 1}</v></c>` +
      `<c r="C${r}" s="23" t="inlineStr"><is><t xml:space="preserve">${escXml(it.name)}</t></is></c>` +
      pic('D', ds, ids[0]) +
      (two ? pic('E', es, ids[1]) : `<c r="E${r}" s="${es}"/>`) +
      `<c r="F${r}" s="13"/></row>`;

    if (!two) mg.push(`D${r}:E${r}`);
  });

  await rd(wasteTemplate.lp, (s) => {
    const a = s.indexOf('<row r="5"');
    const b = s.indexOf('</sheetData>');
    const replaced = a >= 0 && b >= 0 ? s.slice(0, a) + rx + s.slice(b) : s;
    return replaced
      .replace(
        /<dimension ref="[^"]*"\/>/,
        `<dimension ref="B2:F${4 + Math.max(used.length, 1)}"/>`
      )
      .replace(
        /<mergeCells[\s\S]*?<\/mergeCells>/,
        `<mergeCells count="${mg.length}">${mg.map((x) => `<mergeCell ref="${x}"/>`).join('')}</mergeCells>`
      );
  });

  Object.keys(zip.files)
    .filter((p) => /^xl\/media\/image\d\.jpeg$/.test(p))
    .forEach((p) => zip.remove(p));

  if (!N) {
    Object.keys(zip.files)
      .filter((p) => p.startsWith('xl/richData/'))
      .forEach((p) => zip.remove(p));
    zip.remove('xl/metadata.xml');
    await rd('xl/_rels/workbook.xml.rels', (s) =>
      s.replace(
        /<Relationship [^>]*(richValue|rdRich|sheetMetadata)[^>]*\/>/g,
        ''
      )
    );
    await rd('[Content_Types].xml', (s) =>
      s.replace(/<Override [^>]*(richData|metadata\.xml)[^>]*\/>/g, '')
    );
  } else {
    const RX =
      'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
    const sq = (fn: (i: number) => string) =>
      Array.from({ length: N }, (_, i) => fn(i)).join('');

    media.forEach((b, i) => zf(`xl/media/wimg${i + 1}.jpeg`, b));
    zf(
      'xl/richData/richValueRel.xml',
      XH +
        `<richValueRels xmlns="http://schemas.microsoft.com/office/spreadsheetml/2022/richvaluerel" xmlns:r="${RX}">` +
        sq((i) => `<rel r:id="rId${i + 1}"/>`) +
        '</richValueRels>'
    );
    zf(
      'xl/richData/_rels/richValueRel.xml.rels',
      XH +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        sq(
          (i) =>
            `<Relationship Id="rId${i + 1}" Type="${RX}/image" Target="../media/wimg${i + 1}.jpeg"/>`
        ) +
        '</Relationships>'
    );
    zf(
      'xl/richData/rdrichvalue.xml',
      XH +
        `<rvData xmlns="http://schemas.microsoft.com/office/spreadsheetml/2017/richdata" count="${N}">` +
        sq((i) => `<rv s="0"><v>${i}</v><v>5</v></rv>`) +
        '</rvData>'
    );
    zf(
      'xl/metadata.xml',
      XH +
        `<metadata xmlns="${NS}" xmlns:xlrd="http://schemas.microsoft.com/office/spreadsheetml/2017/richdata">` +
        '<metadataTypes count="1"><metadataType name="XLRICHVALUE" minSupportedVersion="120000" copy="1" pasteAll="1" pasteValues="1" merge="1" splitFirst="1" rowColShift="1" clearFormats="1" clearComments="1" assign="1" coerce="1"/></metadataTypes>' +
        `<futureMetadata name="XLRICHVALUE" count="${N}">` +
        sq(
          (i) =>
            `<bk><extLst><ext uri="{3e2802c4-a4d2-4d8b-9148-e3be6c30e623}"><xlrd:rvb i="${i}"/></ext></extLst></bk>`
        ) +
        '</futureMetadata>' +
        `<valueMetadata count="${N}">` +
        sq((i) => `<bk><rc t="1" v="${i}"/></bk>`) +
        '</valueMetadata></metadata>'
    );
  }

  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
}

export function buildWasteFilename(templateName: string, dateYmd: string): string {
  const dd = dateYmd.split('-').reverse().join('-');
  const base = templateName.replace(/\.xlsx$/i, '');
  return (
    (/\d{2}-\d{2}-\d{4}$/.test(base)
      ? base.replace(/\d{2}-\d{2}-\d{4}$/, dd)
      : `${base}_${dd}`) + '.xlsx'
  );
}
