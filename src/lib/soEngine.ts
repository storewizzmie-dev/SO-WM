import JSZip from 'jszip';
import * as XLSX from 'xlsx';
import {
  BIN64,
  DEFAULT_SALES_TEMPLATE_FILENAME,
  DEFAULT_SO_TEMPLATE_FILENAME,
  DRAW,
  SALES_TPL64,
  SO_TPL64,
  SRC_TPL,
} from '../data/embeddedAssets';

export const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
export const RNS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

const KEYF = new Set([
  'WIP - BOLA KEJU',
  'WIP - CEKER',
  'WIP - LUMPIA AYAM',
  'WIP - LUMPIA UDANG',
  'WIP - PAO AYAM',
  'WIP - SIOMAY',
  'WIP - UDANG KEJU',
  'WIP - UDANG RAMBUTAN',
]);

export interface SheetRef {
  name: string;
  path: string;
}

export interface SOItem {
  row: number;
  no: string;
  name: string;
  unit: string;
  tj: number | null;
  ti: number | null;
  g: string;
  gf: string;
  h: string;
  hf: string;
  l: string;
}

export interface SOColumnMap {
  unit: string;
  g: string;
  h: string;
  i: string;
  j: string;
  k: string;
  l: string;
  m: string;
  n: string;
}

export interface SOTemplate {
  buf: ArrayBuffer;
  main: string;
  sheets: SheetRef[];
  items: SOItem[];
  name: string;
  hasLegacyCols: boolean;
  cols: SOColumnMap;
}

export interface ESBData {
  pack: Map<string, number>;
  lain: Map<string, number>;
  names: Set<string>;
  name: string;
}

export interface ItemInputs {
  g?: string;
  h?: string;
  l?: string;
  k?: string;
  j?: string;
}

export type SOStateMap = Record<string, ItemInputs>;

export interface ESBMatchResult {
  K: Record<string, number>;
  fuzzy: [string, string][];
  missing: string[];
}

export interface StationImportResult {
  filled: number;
  skipped: number;
  fuzzy: [string, string][];
  notFound: string[];
  updates: Record<string, string>;
}

export interface CalculatedItem {
  g: number | null;
  h: number | null;
  l: number | null;
  q: number;
  has: boolean;
  j: { v: number | null; src: string };
  k: number | undefined;
  m: number;
  n: number;
  s: ItemInputs;
}

export const norm = (s: unknown): string =>
  String(s == null ? '' : s)
    .toUpperCase()
    .replace(/[\u00a0\t\r\n]/g, ' ')
    .replace(/\u200b/g, '')
    .replace(/\s+/g, ' ')
    .trim();

export const nu = (s: unknown): string =>
  String(s == null ? '' : s)
    .toUpperCase()
    .replace(/[\s\u00a0\u200b.]/g, '');

export const r2 = (x: number): number =>
  Math.round((+(x * 1e6).toFixed(0) / 1e6 + Number.EPSILON) * 100) / 100;

export const fmt = (x: number | null | undefined): string =>
  x == null || Number.isNaN(x) ? '–' : String(Math.round(x * 1000) / 1000);

export const escXml = (s: unknown): string =>
  String(s).replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] || c)
  );

export const itemKey = (it: Pick<SOItem, 'name' | 'unit'>): string =>
  norm(it.name) + '|' + nu(it.unit);

export const ymd = (d: Date): string =>
  d.getFullYear() +
  '-' +
  String(d.getMonth() + 1).padStart(2, '0') +
  '-' +
  String(d.getDate()).padStart(2, '0');

export const isExpr = (s: unknown): boolean =>
  /[0-9)]\s*[-+*/×]/.test(String(s).trim());

/**
 * Safe recursive-descent arithmetic evaluator supporting +, -, *, /, unary +/-, parentheses, and decimals.
 * Matches original ev() behavior: empty -> null, invalid/Infinity -> NaN.
 */
export function ev(raw: unknown): number | null {
  const s = String(raw == null ? '' : raw)
    .trim()
    .replace(/^=/, '')
    .replace(/×/g, '*')
    .replace(/,/g, '.');
  if (!s) return null;
  if (!/^[0-9+\-*/().\s]+$/.test(s)) return Number.NaN;

  const expr = s.replace(/\s+/g, '');
  let pos = 0;

  function parseExpression(): number {
    let left = parseTerm();
    while (pos < expr.length && (expr[pos] === '+' || expr[pos] === '-')) {
      const op = expr[pos++];
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  function parseTerm(): number {
    let left = parseFactor();
    while (pos < expr.length && (expr[pos] === '*' || expr[pos] === '/')) {
      const op = expr[pos++];
      const right = parseFactor();
      left = op === '*' ? left * right : left / right;
    }
    return left;
  }

  function parseFactor(): number {
    if (pos < expr.length && (expr[pos] === '+' || expr[pos] === '-')) {
      const op = expr[pos++];
      const val = parseFactor();
      return op === '-' ? -val : val;
    }
    if (expr[pos] === '(') {
      pos++;
      const val = parseExpression();
      if (expr[pos] !== ')') return Number.NaN;
      pos++;
      return val;
    }
    const start = pos;
    let hasDot = false;
    while (pos < expr.length && ((expr[pos] >= '0' && expr[pos] <= '9') || expr[pos] === '.')) {
      if (expr[pos] === '.') {
        if (hasDot) return Number.NaN;
        hasDot = true;
      }
      pos++;
    }
    if (start === pos) return Number.NaN;
    const token = expr.slice(start, pos);
    if (token === '.') return Number.NaN;
    return parseFloat(token);
  }

  try {
    const result = parseExpression();
    if (pos !== expr.length || !Number.isFinite(result)) return Number.NaN;
    return result;
  } catch {
    return Number.NaN;
  }
}

export function qty(v: unknown): number | null {
  if (typeof v === 'number') return v;
  if (typeof v !== 'string') return null;
  let s = v.replace(/[\s\u00a0\u200b]/g, '');
  if (!s) return null;
  if (s.includes('.') && s.includes(',')) {
    s =
      s.lastIndexOf(',') > s.lastIndexOf('.')
        ? s.replace(/\./g, '').replace(',', '.')
        : s.replace(/,/g, '');
  } else if (s.includes(',')) {
    s = s.replace(/,/g, '.');
  }
  return /^-?(\d+\.?\d*|\.\d+)$/.test(s) ? parseFloat(s) : null;
}

function bg(s: string): [Map<string, number>, number] {
  const clean = s.replace(/[^A-Z0-9]/g, '');
  const m = new Map<string, number>();
  for (let i = 0; i < clean.length - 1; i++) {
    const b = clean.slice(i, i + 2);
    m.set(b, (m.get(b) || 0) + 1);
  }
  return [m, Math.max(clean.length - 1, 0)];
}

export function dice(a: string, b: string): number {
  const [x, n] = bg(a);
  const [y, m] = bg(b);
  if (!n || !m) return 0;
  let c = 0;
  x.forEach((v, k) => {
    const yv = y.get(k);
    if (yv != null) c += Math.min(v, yv);
  });
  return (2 * c) / (n + m);
}

export const pd = (s: string): Document =>
  new DOMParser().parseFromString(s, 'application/xml');

export const colOf = (r: string): string => r.replace(/\d+/g, '');

export function cellMap(row: Element): Record<string, Element> {
  const m: Record<string, Element> = {};
  for (const c of Array.from(row.children)) {
    const ref = c.getAttribute('r') || '';
    m[colOf(ref)] = c;
  }
  return m;
}

export function sstOf(doc: Document): string[] {
  return Array.from(doc.getElementsByTagNameNS(NS, 'si')).map(
    (x) => x.textContent || ''
  );
}

export function ct(c: Element | undefined, sst: string[]): string {
  if (!c) return '';
  const t = c.getAttribute('t');
  const v = c.getElementsByTagNameNS(NS, 'v')[0];
  if (t === 's') return (v && sst[+ (v.textContent || '0')]) || '';
  if (t === 'inlineStr') return c.textContent || '';
  return v ? v.textContent || '' : '';
}

export async function getSheets(zip: JSZip): Promise<SheetRef[]> {
  const wbFile = zip.file('xl/workbook.xml');
  const rlFile = zip.file('xl/_rels/workbook.xml.rels');
  if (!wbFile || !rlFile) throw new Error('Struktur file Excel tidak valid.');

  const wb = pd(await wbFile.async('string'));
  const rl = pd(await rlFile.async('string'));
  const tg: Record<string, string> = {};
  Array.from(rl.getElementsByTagName('Relationship')).forEach((r) => {
    const t = r.getAttribute('Target') || '';
    const id = r.getAttribute('Id') || '';
    tg[id] = t[0] === '/' ? t.slice(1) : 'xl/' + t;
  });
  return Array.from(wb.getElementsByTagName('sheet')).map((s) => ({
    name: s.getAttribute('name') || '',
    path: tg[s.getAttributeNS(RNS, 'id') || ''] || '',
  }));
}

export async function parseSOTemplateBuffer(
  buf: ArrayBuffer,
  name: string
): Promise<{
  template: SOTemplate;
  initialState: SOStateMap;
}> {
  const zip = await JSZip.loadAsync(buf);
  const sh = await getSheets(zip);
  const main = sh.find((s) => /HITUNG/i.test(s.name)) || sh[sh.length - 1];
  if (!main) throw new Error('Sheet tidak ditemukan di file template.');

  const sf = zip.file('xl/sharedStrings.xml');
  const sst = sf ? sstOf(pd(await sf.async('string'))) : [];
  const mainFile = zip.file(main.path);
  if (!mainFile) throw new Error('File worksheet utama tidak ditemukan.');

  const doc = pd(await mainFile.async('string'));
  const rows = Array.from(doc.getElementsByTagNameNS(NS, 'row'));

  let h = -1;
  rows.forEach((r, i) => {
    if (h < 0) {
      const c = cellMap(r).B;
      if (c && norm(ct(c, sst)) === 'PRODUCT NAME') h = i;
    }
  });
  if (h < 0) {
    throw new Error(
      `Judul kolom “Product Name” tidak ditemukan di sheet “${main.name}”.`
    );
  }

  const headerCells = cellMap(rows[h]);
  const hasLegacyCols = norm(ct(headerCells.C, sst)) !== 'UNIT';
  const cols: SOColumnMap = hasLegacyCols
    ? {
        unit: 'F',
        g: 'G',
        h: 'H',
        i: 'I',
        j: 'J',
        k: 'K',
        l: 'L',
        m: 'M',
        n: 'N',
      }
    : {
        unit: 'C',
        g: 'D',
        h: 'E',
        i: 'F',
        j: 'G',
        k: 'H',
        l: 'I',
        m: 'J',
        n: 'K',
      };

  const items: SOItem[] = [];
  for (let i = h + 1; i < rows.length; i++) {
    const m = cellMap(rows[i]);
    const nm = ct(m.B, sst);
    if (!norm(nm)) continue;

    const n = (col: string): number | null => {
      const v = ct(m[col], sst);
      return v === '' ? null : parseFloat(v);
    };

    const gv = (col: string): [string, string] => {
      const e = m[col];
      if (!e) return ['', ''];
      const f = e.getElementsByTagNameNS(NS, 'f')[0];
      const fx = f && f.textContent?.trim() ? f.textContent.trim() : '';
      let v = ct(e, sst);
      if (v === '' && fx) {
        const r = ev(fx);
        v = r == null || Number.isNaN(r) ? '' : String(Math.round(r * 1e6) / 1e6);
      }
      return [v, fx];
    };

    const [g, gf] = gv(cols.g);
    const [hVal, hf] = gv(cols.h);
    const [l] = gv(cols.l);

    items.push({
      row: +(rows[i].getAttribute('r') || '0'),
      no: ct(m.A, sst).trim() || String(items.length + 1),
      name: nm.trim(),
      unit: ct(m[cols.unit], sst).trim(),
      tj: n(cols.j),
      ti: n(cols.i),
      g,
      gf,
      h: hVal,
      hf,
      l,
    });
  }

  const template: SOTemplate = {
    buf,
    main: main.path,
    sheets: sh,
    items,
    name,
    hasLegacyCols,
    cols,
  };

  const initialState: SOStateMap = {};
  items.forEach((it) => {
    initialState[itemKey(it)] = { g: it.g, h: it.h, l: it.l };
  });

  return { template, initialState };
}

export async function parseSOTemplate(file: File): Promise<{
  template: SOTemplate;
  initialState: SOStateMap;
}> {
  const buf = await file.arrayBuffer();
  return parseSOTemplateBuffer(buf, file.name);
}

export async function loadEmbeddedSOTemplate(): Promise<SOTemplate> {
  const bytes = Uint8Array.from(atob(SO_TPL64), (ch) => ch.charCodeAt(0));
  const { template } = await parseSOTemplateBuffer(
    bytes.buffer,
    DEFAULT_SO_TEMPLATE_FILENAME
  );
  return template;
}

const EXTRA_SALES_ITEMS: Array<{
  no: number;
  name: string;
  unit: string;
}> = [
  {
    no: 31,
    name: 'Bungkus Dimsum / Sushi',
    unit: 'Pcs',
  },
  {
    no: 32,
    name: 'Bungkus Mie / Rice Bowl',
    unit: 'Pcs',
  },
];

export async function loadEmbeddedSalesTemplate(): Promise<SOTemplate> {
  const bytes = Uint8Array.from(atob(SALES_TPL64), (ch) => ch.charCodeAt(0));
  const { template } = await parseSOTemplateBuffer(
    bytes.buffer,
    DEFAULT_SALES_TEMPLATE_FILENAME
  );
  const existingNames = new Set(template.items.map((it) => norm(it.name)));
  let nextRow =
    template.items.reduce((mx, it) => Math.max(mx, it.row), 4) + 1;
  for (const extra of EXTRA_SALES_ITEMS) {
    if (existingNames.has(norm(extra.name))) continue;
    template.items.push({
      row: nextRow++,
      no: String(extra.no),
      name: extra.name,
      unit: extra.unit,
      tj: null,
      ti: 0,
      g: '',
      gf: '',
      h: '',
      hf: '',
      l: '',
    });
  }
  return template;
}

const TPL_DB_NAME = 'so_daily_cache';
const TPL_STORE_NAME = 'templates';

function openTemplateDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(TPL_DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(TPL_STORE_NAME)) {
        req.result.createObjectStore(TPL_STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveCachedTemplate(
  buf: ArrayBuffer,
  name: string,
  key = 'so_template'
): Promise<void> {
  try {
    if (typeof indexedDB === 'undefined') return;
    const db = await openTemplateDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(TPL_STORE_NAME, 'readwrite');
      tx.objectStore(TPL_STORE_NAME).put({ buf: buf.slice(0), name }, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignore storage errors
  }
}

export async function loadCachedTemplate(
  key = 'so_template'
): Promise<{
  buf: ArrayBuffer;
  name: string;
} | null> {
  try {
    if (typeof indexedDB === 'undefined') return null;
    const db = await openTemplateDB();
    const res = await new Promise<{ buf: ArrayBuffer; name: string } | null>(
      (resolve, reject) => {
        const tx = db.transaction(TPL_STORE_NAME, 'readonly');
        const req = tx.objectStore(TPL_STORE_NAME).get(key);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      }
    );
    db.close();
    return res && res.buf && res.name ? res : null;
  } catch {
    return null;
  }
}

export async function parseESBFile(file: File): Promise<ESBData> {
  const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
  const ws = wb.Sheets['Report'] || wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json<(string | number | null)[]>(ws, {
    header: 1,
    raw: true,
    defval: null,
  });

  const pack = new Map<string, number>();
  const lain = new Map<string, number>();
  let cn = '';
  let cu = '';

  for (const r of rows) {
    const n = norm(r[1]);
    const u = nu(r[4]);
    if (n) cn = n;
    if (u) cu = u;
    if (!cn) continue;
    const q = qty(r[5]);
    if (q == null) continue;
    const d = cu.includes('PACK') ? pack : lain;
    d.set(cn, (d.get(cn) || 0) + q);
  }

  return {
    pack,
    lain,
    names: new Set([...pack.keys(), ...lain.keys()]),
    name: file.name,
  };
}

export function matchESB(
  template: SOTemplate | null,
  esb: ESBData | null
): ESBMatchResult {
  const K: Record<string, number> = {};
  const fuzzy: [string, string][] = [];
  const missing: string[] = [];

  if (!template || !esb) return { K, fuzzy, missing };

  const names = Array.from(esb.names);
  const cache = new Map<string, string | null>();
  const by: Record<string, SOItem[]> = {};

  template.items.forEach((it) => {
    const nn = norm(it.name);
    (by[nn] = by[nn] || []).push(it);
  });

  const resolveName = (n: string): string | null => {
    if (esb.names.has(n)) return n;
    if (cache.has(n)) return cache.get(n) ?? null;
    let best: string | null = null;
    let bestScore = 0;
    for (const x of names) {
      const s = dice(n, x);
      if (s > bestScore) {
        bestScore = s;
        best = x;
      }
    }
    const r = bestScore >= 0.85 ? best : null;
    cache.set(n, r);
    if (r) fuzzy.push([n, r]);
    return r;
  };

  for (const it of template.items) {
    const n = norm(it.name);
    const u = nu(it.unit);
    const k = itemKey(it);
    if (n.includes('TONG TJI') || n.includes('FRESH MILK')) continue;

    const m = resolveName(n);
    const tp = m ? esb.pack.get(m) || 0 : 0;
    const tl = m ? esb.lain.get(m) || 0 : 0;
    const ada = !!m;

    if (KEYF.has(n)) {
      const por = /PORSI|PCS/;
      const hp = by[n].some((x) => por.test(nu(x.unit)));
      if (hp) {
        if (por.test(u)) {
          if (ada) K[k] = r2(tp * 10 + tl);
          else missing.push(it.name);
        }
      } else if (u.includes('PACK')) {
        if (ada) K[k] = r2(tp);
        else missing.push(it.name);
      }
    } else {
      if (ada) K[k] = r2(tp + tl);
      else missing.push(it.name);
    }
  }

  return { K, fuzzy, missing };
}

export function formatStationValue(v: number): string {
  return String(v).replace('.', ',');
}

export function stVal(raw: unknown, unit: string): number | null {
  const dec = /^(KG|L)$/.test(nu(unit));
  const R = (x: number) => Math.trunc(+(x * 100).toFixed(6)) / 100;

  if (typeof raw === 'number') return dec ? R(raw) : raw;
  const s = String(raw == null ? '' : raw).trim();
  if (!s || /^\(?[-–—\s]*\)?$/.test(s)) return null;

  const one = (t: string): number | null => {
    const token = String(t).trim();
    const m = token.match(/\d[\d.,]*/);
    if (!m) return null;
    let x = m[0].replace(/[.,]+$/, '');
    const rest = token.slice((m.index || 0) + m[0].length).trim();

    if (dec) {
      const explicitKgL = /^(kg|kilo|kilogram|l|ltr|liter)\b/i.test(rest);
      const explicitGramMl = /^(g|gr|gram|ml)\b/i.test(rest);

      if (x.includes('.') && x.includes(',')) {
        const normalized =
          x.lastIndexOf(',') > x.lastIndexOf('.')
            ? x.replace(/\./g, '').replace(',', '.')
            : x.replace(/,/g, '');
        const v = parseFloat(normalized);
        if (Number.isNaN(v)) return null;
        return R(explicitGramMl ? v / 1000 : v);
      }

      if (x.includes(',')) {
        const v = parseFloat(x.replace(',', '.'));
        if (Number.isNaN(v)) return null;
        return R(explicitGramMl ? v / 1000 : v);
      }

      if (/^\d{1,3}(\.\d{3})+$/.test(x)) {
        const v = parseFloat(x.replace(/\./g, ''));
        if (Number.isNaN(v)) return null;
        return R(v / 1000);
      }

      if (x.includes('.')) {
        const v = parseFloat(x);
        if (Number.isNaN(v)) return null;
        return R(explicitGramMl ? v / 1000 : v);
      }

      const v = parseFloat(x);
      if (Number.isNaN(v)) return null;
      return R(explicitKgL ? v : v / 1000);
    }

    x = /^\d{1,3}([.,]\d{3})+$/.test(x)
      ? x.replace(/[.,]/g, '')
      : x.replace(',', '.');
    const v = parseFloat(x);
    return Number.isNaN(v) ? null : v;
  };

  if (s.includes('=')) return one(s.split('=').pop() || '');
  if (s.includes('+')) {
    const p = s.split('+');
    if (/[a-zA-Z]/.test(s)) return one(p[0]);
    let t = 0;
    let ok = false;
    p.forEach((x) => {
      const v = one(x);
      if (v != null) {
        t += v;
        ok = true;
      }
    });
    return ok ? (dec ? R(t) : t) : null;
  }
  return one(s);
}

export async function parseStationFile(
  file: File,
  template: SOTemplate
): Promise<StationImportResult> {
  const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
  const ws = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json<(string | number | null)[]>(ws, {
    header: 1,
    raw: true,
    defval: null,
  });

  let hi = -1;
  let ci = 0;
  let si = 1;
  rows.forEach((r, i) => {
    if (hi < 0) {
      const a = r.findIndex((c) => norm(c) === 'NAMA BARANG');
      const b = r.findIndex((c) => norm(c) === 'STATION');
      if (a >= 0 && b >= 0) {
        hi = i;
        ci = a;
        si = b;
      }
    }
  });

  const names = Array.from(new Set(template.items.map((it) => norm(it.name))));
  let filled = 0;
  let skipped = 0;
  const fuzzy: [string, string][] = [];
  const notFound: string[] = [];
  const updates: Record<string, string> = {};

  for (let i = hi + 1; i < rows.length; i++) {
    const r = rows[i];
    const n = norm(r[ci]);
    if (!n) continue;

    let m: string | null = names.includes(n) ? n : null;
    if (!m) {
      let best: string | null = null;
      let bestScore = 0;
      for (const x of names) {
        const s = dice(n, x);
        if (s > bestScore) {
          bestScore = s;
          best = x;
        }
      }
      if (bestScore >= 0.85 && best) {
        m = best;
        fuzzy.push([String(r[ci] ?? ''), best]);
      }
    }
    if (!m) {
      notFound.push(String(r[ci] ?? ''));
      continue;
    }

    let any = false;
    for (const it of template.items.filter((x) => norm(x.name) === m)) {
      const v = stVal(r[si], it.unit);
      if (v == null) continue;
      updates[itemKey(it)] = formatStationValue(v);
      any = true;
    }
    if (any) filled++;
    else skipped++;
  }

  return { filled, skipped, fuzzy, notFound, updates };
}

export function parseStationText(
  text: string,
  template: SOTemplate
): StationImportResult {
  const names = Array.from(new Set(template.items.map((it) => norm(it.name))));
  const re =
    /^(.*?)\s+((?:\(?[-–—]+\)?|\d[\d.,]*(?:\s*[+=]\s*\d[\d.,]*)*(?:\s*[A-Za-z]+)?))\s*$/;

  const resolveItemName = (
    rawName: string
  ): { match: string | null; isFuzzy: boolean } => {
    const n = norm(rawName);
    if (!n) return { match: null, isFuzzy: false };
    if (names.includes(n)) return { match: n, isFuzzy: false };
    let best: string | null = null;
    let bestScore = 0;
    for (const x of names) {
      const s = dice(n, x);
      if (s > bestScore) {
        bestScore = s;
        best = x;
      }
    }
    if (bestScore >= 0.85 && best) {
      return { match: best, isFuzzy: true };
    }
    return { match: null, isFuzzy: false };
  };

  let filled = 0;
  let skipped = 0;
  const fuzzy: [string, string][] = [];
  const notFound: string[] = [];
  const updates: Record<string, string> = {};

  for (const ln of text.split(/\r?\n/)) {
    const t = ln.trim();
    if (!t) continue;

    const cleaned = t.replace(/^\d+\s*[.)](?:\s+|(?=[A-Za-z]))/, '').trim();

    let rawName = '';
    let rawVal = '';
    let matched: string | null = null;
    let isFuzzy = false;

    const eqIdx = cleaned.indexOf('=');
    if (eqIdx > 0) {
      const left = cleaned.slice(0, eqIdx).trim();
      const right = cleaned.slice(eqIdx + 1).trim();
      const res = resolveItemName(left);
      if (res.match) {
        rawName = left;
        rawVal = right;
        matched = res.match;
        isFuzzy = res.isFuzzy;
      }
    }

    if (!matched) {
      const m = re.exec(cleaned);
      if (!m) {
        notFound.push(t);
        continue;
      }
      rawName = m[1];
      rawVal = m[2];
      const res = resolveItemName(rawName);
      matched = res.match;
      isFuzzy = res.isFuzzy;
    }

    if (!matched) {
      notFound.push(t);
      continue;
    }

    if (isFuzzy) {
      fuzzy.push([rawName, matched]);
    }

    let any = false;
    for (const it of template.items.filter((x) => norm(x.name) === matched)) {
      const v = stVal(rawVal, it.unit);
      if (v == null) continue;
      updates[itemKey(it)] = formatStationValue(v);
      any = true;
    }
    if (any) filled++;
    else skipped++;
  }

  return { filled, skipped, fuzzy, notFound, updates };
}

export function calcItem(
  it: SOItem,
  state: SOStateMap,
  esbK: Record<string, number>
): CalculatedItem {
  const k = itemKey(it);
  const s = state[k] || {};
  const g = ev(s.g);
  const h = ev(s.h);
  const l = ev(s.l);
  const has = (s.g || '').trim() !== '' || (s.h || '').trim() !== '';
  const q =
    (g == null || Number.isNaN(g) ? 0 : g) +
    (h == null || Number.isNaN(h) ? 0 : h);

  const j =
    s.j != null && s.j !== ''
      ? { v: ev(s.j), src: 'manual' }
      : { v: it.tj, src: it.tj == null ? 'kosong' : '' };

  const manualK = ev(s.k);
  const kk =
    (s.k || '').trim() !== '' && manualK != null && !Number.isNaN(manualK)
      ? manualK
      : esbK[k];

  const m =
    (j.v == null || Number.isNaN(j.v) ? 0 : j.v) -
    (kk == null || Number.isNaN(kk) ? 0 : kk) +
    (l == null || Number.isNaN(l) ? 0 : l);

  return { g, h, l, q, has, j, k: kk, m, n: q - m, s };
}

export function setV(doc: Document, c: Element | undefined, v: number | null) {
  if (!c) return;
  c.removeAttribute('t');
  let e = c.getElementsByTagNameNS(NS, 'v')[0];
  if (v == null || Number.isNaN(v)) {
    if (e) c.removeChild(e);
    return;
  }
  if (!e) {
    e = doc.createElementNS(NS, 'v');
    c.appendChild(e);
  }
  e.textContent = String(v);
}

export function putCell(
  doc: Document,
  row: Element,
  col: string,
  v: number | null,
  f: string | null,
  sty: string | null | undefined
) {
  const ref = col + (row.getAttribute('r') || '');
  let c = Array.from(row.children).find((x) => x.getAttribute('r') === ref);
  if (!c) {
    c = doc.createElementNS(NS, 'c');
    c.setAttribute('r', ref);
    if (sty) c.setAttribute('s', sty);
    const ci = (x: string) =>
      Array.from(x).reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0);
    const bf = Array.from(row.children).find(
      (x) => ci(colOf(x.getAttribute('r') || '')) > ci(col)
    );
    row.insertBefore(c, bf || null);
  }
  while (c.firstChild) c.removeChild(c.firstChild);
  c.removeAttribute('t');
  if (f) {
    const fe = doc.createElementNS(NS, 'f');
    fe.textContent = f;
    c.appendChild(fe);
  }
  if (v != null && !Number.isNaN(v)) {
    const ve = doc.createElementNS(NS, 'v');
    ve.textContent = String(v);
    c.appendChild(ve);
  }
}

export function ovbaDec(b: Uint8Array): Uint8Array {
  const o: number[] = [];
  let p = 1;
  while (p < b.length) {
    const h = b[p] | (b[p + 1] << 8);
    const end = Math.min(p + (h & 0xfff) + 3, b.length);
    const cs = o.length;
    p += 2;
    if (!(h & 0x8000)) {
      for (let i = 0; i < 4096 && p < b.length; i++) o.push(b[p++]);
      continue;
    }
    while (p < end) {
      const f = b[p++];
      for (let k = 0; k < 8 && p < end; k++) {
        if (!((f >> k) & 1)) {
          o.push(b[p++]);
        } else {
          const t = b[p] | (b[p + 1] << 8);
          p += 2;
          const bc = Math.max(Math.ceil(Math.log2(o.length - cs)), 4);
          const lm = 0xffff >> bc;
          const of = ((t & ~lm & 0xffff) >> (16 - bc)) + 1;
          const ln = (t & lm) + 3;
          for (let i = 0; i < ln; i++) o.push(o[o.length - of]);
        }
      }
    }
  }
  return Uint8Array.from(o);
}

export function ovbaEnc(d: Uint8Array): Uint8Array {
  const o: number[] = [1];
  for (let s = 0; s < d.length; s += 4096) {
    const ch = d.subarray(s, s + 4096);
    const c: number[] = [];
    let pos = 0;
    while (pos < ch.length) {
      const fi = c.length;
      c.push(0);
      let fl = 0;
      for (let k = 0; k < 8 && pos < ch.length; k++) {
        let bl = 0;
        let bo = 0;
        if (pos > 0) {
          const bc = Math.max(Math.ceil(Math.log2(pos)), 4);
          const ml = (0xffff >> bc) + 3;
          for (let q = 1; q <= pos; q++) {
            let l = 0;
            while (
              l < ml &&
              pos + l < ch.length &&
              ch[pos + l - q] === ch[pos + l]
            ) {
              l++;
            }
            if (l > bl) {
              bl = l;
              bo = q;
            }
          }
          if (bl >= 3) {
            const t = ((bo - 1) << (16 - bc)) | (bl - 3);
            c.push(t & 255, t >> 8);
            fl |= 1 << k;
            pos += bl;
            continue;
          }
        }
        c.push(ch[pos++]);
      }
      c[fi] = fl;
    }
    if (c.length > 4095) {
      const h = 4095 | (3 << 12);
      o.push(h & 255, h >> 8);
      const r = new Uint8Array(4096);
      r.set(ch);
      for (const x of r) o.push(x);
    } else {
      const h = ((c.length - 1) & 0xfff) | (3 << 12) | 0x8000;
      o.push(h & 255, h >> 8);
      for (const x of c) o.push(x);
    }
  }
  return Uint8Array.from(o);
}

interface CFBEntryLike {
  name: string;
  type: number;
  color: number;
  L: number;
  R: number;
  C: number;
  content: Uint8Array | number[] | null;
  size: number;
}

interface CFBContainerLike {
  FullPaths: string[];
  FileIndex: CFBEntryLike[];
}

interface CFBLike {
  read: (data: Uint8Array, opts: { type: 'buffer' }) => CFBContainerLike;
  find: (cfb: CFBContainerLike, path: string) => CFBEntryLike | null;
  write: (cfb: CFBContainerLike, opts: { type: 'buffer' }) => ArrayLike<number>;
  utils: {
    cfb_del: (cfb: CFBContainerLike, name: string) => boolean;
    cfb_gc: (cfb: CFBContainerLike) => void;
  };
}

function msCfbNameCmp(a: string, b: string): number {
  if (a.length !== b.length) return a.length - b.length;
  const ua = a.toUpperCase();
  const ub = b.toUpperCase();
  return ua < ub ? -1 : ua > ub ? 1 : 0;
}

function buildBalancedRBTree(
  indices: number[],
  fileIndex: CFBEntryLike[]
): number {
  if (indices.length === 0) return -1;
  const maxDepth = Math.floor(Math.log2(indices.length));
  const build = (lo: number, hi: number, depth: number): number => {
    if (lo > hi) return -1;
    const mid = (lo + hi) >> 1;
    const idx = indices[mid];
    const node = fileIndex[idx];
    node.L = build(lo, mid - 1, depth + 1);
    node.R = build(mid + 1, hi, depth + 1);
    // Color nodes at the deepest incomplete level RED (0), all others BLACK (1)
    node.color = depth > 0 && depth === maxDepth ? 0 : 1;
    return idx;
  };
  const root = build(0, indices.length - 1, 0);
  if (root !== -1) fileIndex[root].color = 1;
  return root;
}

function balanceCfbDirectory(cfb: CFBContainerLike): void {
  const childrenByParent = new Map<string, number[]>();
  for (let i = 1; i < cfb.FullPaths.length; i++) {
    const p = cfb.FullPaths[i];
    const trimmed = p.endsWith('/') ? p.slice(0, -1) : p;
    const parent = trimmed.slice(0, trimmed.lastIndexOf('/') + 1);
    const list = childrenByParent.get(parent) || [];
    list.push(i);
    childrenByParent.set(parent, list);
  }
  for (let i = 0; i < cfb.FullPaths.length; i++) {
    const e = cfb.FileIndex[i];
    e.L = -1;
    e.R = -1;
    e.C = -1;
    e.color = 1;
  }
  for (let i = 0; i < cfb.FullPaths.length; i++) {
    const p = cfb.FullPaths[i];
    const e = cfb.FileIndex[i];
    if (e.type === 5 || e.type === 1) {
      const kids = childrenByParent.get(p);
      if (kids && kids.length > 0) {
        kids.sort((ia, ib) =>
          msCfbNameCmp(cfb.FileIndex[ia].name, cfb.FileIndex[ib].name)
        );
        e.C = buildBalancedRBTree(kids, cfb.FileIndex);
      }
    }
  }
}

// Standard MS-OVBA 2.3.1.15-17 & 2.4.4.1 SHA-1 VBA project password protection ("Open123")
// Matches Excel / EPPlus ExcelVbaProtection.SetPassword format:
//   ID  = "{00000000-0000-0000-0000-000000000000}" (projKey = 0xAC)
//   CMG = VbeProtected (0x04, 0x00, 0x00, 0x00)
//   DPB = 29-byte PasswordHashData (0xFF + nullBits + 4-byte Key + 20-byte SHA-1(Password||Key) + 0x00)
//   GC  = VisibilityState false (0x00)
const VBA_LOCK_ID = '{00000000-0000-0000-0000-000000000000}';
const VBA_LOCK_CMG = '4C4EE0B6600664066402680268';
const VBA_LOCK_DPB =
  '989A345B515B51A4AF5C510CE56B21492F2AC6685A120E96D3F2B38882D38DBE72DBD119';
const VBA_LOCK_GC = 'E4E64876C85BC95BC95B';

function protectProjectWithStandardPassword(projText: string): string {
  return projText
    .replace(/^ID="[^"]*"/m, `ID="${VBA_LOCK_ID}"`)
    .replace(/^CMG="[^"]*"/m, `CMG="${VBA_LOCK_CMG}"`)
    .replace(/^DPB="[^"]*"/m, `DPB="${VBA_LOCK_DPB}"`)
    .replace(/^GC="[^"]*"/m, `GC="${VBA_LOCK_GC}"`)
    .replace(/^(Module1|Sheet2)=.*$/gm, '$1=0, 0, 0, 0, C');
}

const vbaCache: Record<string, Uint8Array> = {};

export type VbaVariant = 'so_daily' | 'sales';

function buildVbaSource(url: string, variant: VbaVariant): string {
  let src = SRC_TPL.replace('{{URL}}', url.replace(/"/g, ''));
  if (variant === 'sales') {
    // 4-column layout: A=No, B=Product Name, C=Unit, D=Penjualan ESB
    src = src
      .replaceAll(
        'wsTujuan.Range("K" & barisAwal & ":K" & lastRowT)',
        'wsTujuan.Range("D" & barisAwal & ":D" & lastRowT)'
      )
      .replaceAll(
        'NormalisasiUnit(wsTujuan.Cells(i, "F").Value)',
        'NormalisasiUnit(wsTujuan.Cells(i, "C").Value)'
      )
      .replaceAll(
        'NormalisasiUnit(wsTujuan.Cells(j, "F").Value)',
        'NormalisasiUnit(wsTujuan.Cells(j, "C").Value)'
      )
      .replaceAll('With ws.Cells(baris, "K")', 'With ws.Cells(baris, "D")');
  } else {
    // 11-column SO Daily layout (C/D/E removed): A=No, B=Product Name, C=Unit, ..., H=Penjualan ESB
    src = src
      .replaceAll(
        'wsTujuan.Range("K" & barisAwal & ":K" & lastRowT)',
        'wsTujuan.Range("H" & barisAwal & ":H" & lastRowT)'
      )
      .replaceAll(
        'NormalisasiUnit(wsTujuan.Cells(i, "F").Value)',
        'NormalisasiUnit(wsTujuan.Cells(i, "C").Value)'
      )
      .replaceAll(
        'NormalisasiUnit(wsTujuan.Cells(j, "F").Value)',
        'NormalisasiUnit(wsTujuan.Cells(j, "C").Value)'
      )
      .replaceAll('With ws.Cells(baris, "K")', 'With ws.Cells(baris, "H")');
  }
  return src;
}

export function buildVba(
  url: string,
  variant: VbaVariant = 'so_daily'
): Uint8Array {
  const cacheKey = `${variant}|${url}`;
  if (vbaCache[cacheKey]) return vbaCache[cacheKey];
  const C = XLSX.CFB as unknown as CFBLike;
  const of = C.find;
  C.find = (c, p) =>
    p === '/\u0001Sh33tJ5' ? ({} as CFBEntryLike) : of(c, p);
  try {
    const cfb = C.read(
      Uint8Array.from(atob(BIN64), (c) => c.charCodeAt(0)),
      { type: 'buffer' }
    );
    const fnd = (p: string) => of(cfb, p)!;
    const src = buildVbaSource(url, variant);
    const dirE = fnd('/VBA/dir');
    const dir = ovbaDec(new Uint8Array(dirE.content!));
    const dv = new DataView(dir.buffer, dir.byteOffset);
    const offs: Record<string, number> = {};
    let i = 0;
    let cur = '';
    while (i < dir.length) {
      const id = dv.getUint16(i, true);
      let sz = dv.getUint32(i + 2, true);
      if (id === 9) sz = 6;
      if (id === 0x19)
        cur = String.fromCharCode(...dir.subarray(i + 6, i + 6 + sz));
      if (id === 0x31) {
        offs[cur] = dv.getUint32(i + 6, true);
        dv.setUint32(i + 6, 0, true);
      }
      i += 6 + sz;
    }
    for (const m in offs) {
      const e = fnd('/VBA/' + m);
      const nc =
        m === 'Module1'
          ? ovbaEnc(Uint8Array.from(src, (ch) => ch.charCodeAt(0) & 255))
          : new Uint8Array(e.content!).slice(offs[m]);
      e.content = nc;
      e.size = nc.length;
    }
    const vp = fnd('/VBA/_VBA_PROJECT');
    vp.content = Uint8Array.from([0xcc, 0x61, 0xff, 0xff, 0, 0, 0]);
    vp.size = 7;
    const dc = ovbaEnc(dir);
    dirE.content = dc;
    dirE.size = dc.length;

    // Apply standard Excel MS-OVBA SHA-1 password protection (Lock project for viewing)
    const projE = fnd('/PROJECT');
    const projBytes = new Uint8Array(projE.content!);
    const projStr = Array.from(projBytes, (b) => String.fromCharCode(b)).join(
      ''
    );
    const lockedProj = protectProjectWithStandardPassword(projStr);
    const lockedBytes = Uint8Array.from(
      lockedProj,
      (ch) => ch.charCodeAt(0) & 255
    );
    projE.content = lockedBytes;
    projE.size = lockedBytes.length;

    // Remove stale compiled p-code cache streams (__SRP_*) so Excel recompiles cleanly without VBE7 crashes
    const srpPaths = cfb.FullPaths.filter((p) => /\/VBA\/__SRP_\d+$/.test(p));
    for (const p of srpPaths) {
      const rootPrefix = cfb.FullPaths[0].replace(/\/$/, '');
      const rel = p.startsWith(rootPrefix) ? p.slice(rootPrefix.length) : p;
      C.utils.cfb_del(cfb, rel);
    }
    C.utils.cfb_gc(cfb);
    balanceCfbDirectory(cfb);

    return (vbaCache[cacheKey] = new Uint8Array(
      C.write(cfb, { type: 'buffer' })
    ));
  } finally {
    C.find = of;
  }
}

function colToIdx(col: string): number {
  let n = 0;
  for (let i = 0; i < col.length; i++) {
    n = n * 26 + (col.charCodeAt(i) - 64);
  }
  return n;
}

function idxToCol(idx: number): string {
  let n = idx;
  let out = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

function shiftCellRefStr(ref: string): string {
  return ref.replace(/(\$?)([A-Z]+)(\$?\d+)/g, (_m, d1: string, col: string, row: string) => {
    const idx = colToIdx(col);
    if (idx >= 6) return `${d1}${idxToCol(idx - 3)}${row}`;
    if (idx >= 3) return `${d1}C${row}`;
    return `${d1}${col}${row}`;
  });
}

function shiftFormulaCols(formula: string): string {
  // Shift cell column references >= F left by 3 while preserving quoted string literals
  let out = '';
  let inQuote = false;
  let buf = '';
  const flush = () => {
    if (!buf) return;
    out += buf.replace(
      /(^|[^A-Za-z0-9_])(\$?)([A-Z]+)(\$?\d+)(?![A-Za-z0-9_(])/g,
      (_m, pre: string, d1: string, col: string, row: string) => {
        const idx = colToIdx(col);
        if (idx >= 6) return `${pre}${d1}${idxToCol(idx - 3)}${row}`;
        return `${pre}${d1}${col}${row}`;
      }
    );
    buf = '';
  };
  for (let i = 0; i < formula.length; i++) {
    const ch = formula[i];
    if (ch === '"') {
      if (inQuote) {
        out += ch;
        if (formula[i + 1] === '"') {
          out += formula[++i];
        } else {
          inQuote = false;
        }
      } else {
        flush();
        inQuote = true;
        out += ch;
      }
    } else if (inQuote) {
      out += ch;
    } else {
      buf += ch;
    }
  }
  flush();
  return out;
}

function stripLegacyColumnsFromSheet(doc: Document): void {
  // Remove columns C (Product Code), D (Category), E (Sub Category) completely and shift F.. onward left by 3
  const allRows = Array.from(doc.getElementsByTagNameNS(NS, 'row'));
  for (const row of allRows) {
    const spans = row.getAttribute('spans');
    if (spans) {
      row.setAttribute(
        'spans',
        spans.replace(/(\d+):(\d+)/g, (_m, a: string, b: string) => {
          const na = +a;
          const nb = +b;
          const sa = na >= 6 ? na - 3 : na >= 3 ? 3 : na;
          const sb = nb >= 6 ? nb - 3 : nb >= 3 ? 2 : nb;
          return `${Math.max(1, sa)}:${Math.max(Math.max(1, sa), sb)}`;
        })
      );
    }

    const rowNum = row.getAttribute('r') || '';
    const cells = Array.from(row.children);
    for (const c of cells) {
      const ref = c.getAttribute('r') || '';
      const col = colOf(ref);
      const idx = colToIdx(col);
      if (idx >= 3 && idx <= 5) {
        row.removeChild(c);
        continue;
      }
      if (idx >= 6) {
        c.setAttribute('r', idxToCol(idx - 3) + rowNum);
      }
      const f = c.getElementsByTagNameNS(NS, 'f')[0];
      if (f) {
        const fRef = f.getAttribute('ref');
        if (fRef) f.setAttribute('ref', shiftCellRefStr(fRef));
        if (f.textContent) f.textContent = shiftFormulaCols(f.textContent);
      }
    }
  }

  // Rebuild <cols>: remove 3..5 (Product Code, Category, Sub Category), shift >=6 left by 3
  const colsEl = doc.getElementsByTagNameNS(NS, 'cols')[0];
  if (colsEl) {
    const origCols = Array.from(colsEl.children);
    const nextCols: Element[] = [];
    for (const colEl of origCols) {
      const min = parseInt(colEl.getAttribute('min') || '0', 10);
      const max = parseInt(colEl.getAttribute('max') || '0', 10);
      if (!min || !max) continue;

      // Portion before column 3 (A, B)
      if (min <= 2) {
        const c = colEl.cloneNode(true) as Element;
        c.setAttribute('min', String(min));
        c.setAttribute('max', String(Math.min(max, 2)));
        nextCols.push(c);
      }
      // Portion from column 6 onward -> shift left by 3
      if (max >= 6) {
        const c = colEl.cloneNode(true) as Element;
        c.setAttribute('min', String(Math.max(min, 6) - 3));
        c.setAttribute('max', String(max >= 16384 ? 16384 : max - 3));
        c.removeAttribute('hidden');
        nextCols.push(c);
      }
    }
    while (colsEl.firstChild) colsEl.removeChild(colsEl.firstChild);
    for (const c of nextCols) colsEl.appendChild(c);
  }

  const dim = doc.getElementsByTagNameNS(NS, 'dimension')[0];
  if (dim) {
    const ref = dim.getAttribute('ref');
    if (ref) dim.setAttribute('ref', shiftCellRefStr(ref));
  }

  for (const sel of Array.from(doc.getElementsByTagNameNS(NS, 'selection'))) {
    const ac = sel.getAttribute('activeCell');
    if (ac) sel.setAttribute('activeCell', shiftCellRefStr(ac));
    const sq = sel.getAttribute('sqref');
    if (sq) sel.setAttribute('sqref', shiftCellRefStr(sq));
  }

  for (const mc of Array.from(doc.getElementsByTagNameNS(NS, 'mergeCell'))) {
    const ref = mc.getAttribute('ref');
    if (ref) mc.setAttribute('ref', shiftCellRefStr(ref));
  }
}

const DRAW_SO = DRAW.replace(
  '<xdr:from><xdr:col>15</xdr:col><xdr:colOff>49496</xdr:colOff><xdr:row>0</xdr:row><xdr:rowOff>314968</xdr:rowOff></xdr:from>',
  '<xdr:from><xdr:col>12</xdr:col><xdr:colOff>49496</xdr:colOff><xdr:row>0</xdr:row><xdr:rowOff>314968</xdr:rowOff></xdr:from>'
)
  .replace(
    '<xdr:to><xdr:col>16</xdr:col><xdr:colOff>174512</xdr:colOff><xdr:row>2</xdr:row><xdr:rowOff>117821</xdr:rowOff></xdr:to>',
    '<xdr:to><xdr:col>13</xdr:col><xdr:colOff>174512</xdr:colOff><xdr:row>2</xdr:row><xdr:rowOff>117821</xdr:rowOff></xdr:to>'
  )
  .replace('<a:off x="13937320" y="314968"/>', '<a:off x="11200000" y="314968"/>');

export async function makeSOFile(
  template: SOTemplate,
  state: SOStateMap,
  esbK: Record<string, number>,
  statusUrl: string,
  options?: { blank?: boolean }
): Promise<Blob> {
  const isBlank = !!options?.blank;
  const zip = await JSZip.loadAsync(template.buf);
  const origFile = zip.file.bind(zip);
  const zf = (p: string, d: string | Uint8Array) =>
    origFile(p, d, { createFolders: false });

  const mainFile = zip.file(template.main);
  if (!mainFile) throw new Error('Worksheet utama tidak ditemukan.');

  const doc = pd(await mainFile.async('string'));
  const rows: Record<string, Element> = {};
  Array.from(doc.getElementsByTagNameNS(NS, 'row')).forEach((r) => {
    const num = r.getAttribute('r');
    if (num) rows[num] = r;
  });

  const sty: Record<string, string> = {};
  for (const r of Object.values(rows)) {
    for (const c of Array.from(r.children)) {
      const col = colOf(c.getAttribute('r') || '');
      const sAttr = c.getAttribute('s');
      if (!sty[col] && sAttr) sty[col] = sAttr;
    }
  }

  const colMap = template.cols;
  const Iv: Record<number, number> = {};
  for (const it of template.items) {
    const row = rows[String(it.row)];
    if (!row) continue;

    if (isBlank) {
      putCell(doc, row, colMap.g, null, null, sty[colMap.g]);
      putCell(doc, row, colMap.h, null, null, sty[colMap.h]);
      putCell(doc, row, colMap.j, null, null, sty[colMap.j]);
      putCell(doc, row, colMap.k, null, null, sty[colMap.k]);
      putCell(doc, row, colMap.l, null, null, sty[colMap.l]);

      const m = cellMap(row);
      setV(doc, m[colMap.i], 0);
      setV(doc, m[colMap.m], 0);
      setV(doc, m[colMap.n], 0);
      Iv[it.row] = 0;
      continue;
    }

    const c = calcItem(it, state, esbK);
    const s = c.s;

    for (const [fKey, col] of [
      ['g', colMap.g],
      ['h', colMap.h],
    ] as const) {
      const raw = (s[fKey] || '').trim();
      const v = ev(raw);
      const origFormula = fKey === 'g' ? it.gf : it.hf;
      const origVal = fKey === 'g' ? it.g : it.h;
      if (raw !== '' && v != null && !Number.isNaN(v)) {
        const formula =
          origFormula &&
          raw === String(origVal).trim() &&
          ev(origFormula) != null &&
          !Number.isNaN(ev(origFormula))
            ? origFormula
            : isExpr(raw)
              ? raw
                  .replace(/\s/g, '')
                  .replace(/×/g, '*')
                  .replace(/,/g, '.')
                  .replace(/^=/, '')
              : null;
        putCell(doc, row, col, v, formula, sty[col]);
      } else {
        putCell(doc, row, col, null, null, sty[col]);
      }
    }

    putCell(
      doc,
      row,
      colMap.j,
      c.j.v == null || Number.isNaN(c.j.v) ? null : c.j.v,
      null,
      sty[colMap.j]
    );
    putCell(doc, row, colMap.k, c.k == null ? null : c.k, null, sty[colMap.k]);
    putCell(
      doc,
      row,
      colMap.l,
      (s.l || '').trim() === '' || c.l == null || Number.isNaN(c.l) ? null : c.l,
      null,
      sty[colMap.l]
    );

    const m = cellMap(row);
    setV(doc, m[colMap.i], c.q);
    setV(doc, m[colMap.m], c.m);
    setV(doc, m[colMap.n], c.n);
    Iv[it.row] = c.q;
  }

  // Thoroughly remove Product Code (C), Category (D), Sub Category (E) from Excel output
  if (template.hasLegacyCols) {
    stripLegacyColumnsFromSheet(doc);
  }

  // Never auto-protect sheets in downloaded files
  for (const sp of Array.from(doc.getElementsByTagNameNS(NS, 'sheetProtection'))) {
    sp.parentNode?.removeChild(sp);
  }

  zf(template.main, new XMLSerializer().serializeToString(doc));

  const re = /^'HITUNG-HITUNGAN DARI ESB'![IF](\d+)(?:([*/])(\d+))?$/;
  for (const sh of template.sheets) {
    if (sh.path === template.main) continue;
    const shFile = zip.file(sh.path);
    if (!shFile) continue;
    const d = pd(await shFile.async('string'));
    let changed = false;
    for (const sp of Array.from(d.getElementsByTagNameNS(NS, 'sheetProtection'))) {
      sp.parentNode?.removeChild(sp);
      changed = true;
    }
    for (const c of Array.from(d.getElementsByTagNameNS(NS, 'c'))) {
      const f = c.getElementsByTagNameNS(NS, 'f')[0];
      if (!f) continue;
      const m = re.exec((f.textContent || '').trim());
      if (!m) continue;
      // Opname Qty is now always column F after removing C, D, E
      const updatedFormula = `'HITUNG-HITUNGAN DARI ESB'!F${m[1]}${m[2] ? m[2] + m[3] : ''}`;
      if (f.textContent !== updatedFormula) {
        f.textContent = updatedFormula;
      }
      let v = Iv[+m[1]];
      if (v == null) v = 0;
      if (m[2] === '/') v /= +m[3];
      else if (m[2] === '*') v *= +m[3];
      setV(d, c, v);
      changed = true;
    }
    if (changed) zf(sh.path, new XMLSerializer().serializeToString(d));
  }

  // Export as .xlsm with VBA project & SALIN drawing button in M1
  const rd = async (p: string, fn: (s: string) => string) => {
    const f = zip.file(p);
    if (f) zf(p, fn(await f.async('string')));
  };

  await rd('xl/workbook.xml', (s) => {
    s = s.replace(/<workbookProtection[^>]*\/>/g, '');
    s = s.replace(
      /<calcPr([^>]*?)\s*\/>/,
      (_a, b: string) =>
        '<calcPr' +
        b.replace(/\s*fullCalcOnLoad="[^"]*"/, '') +
        ' fullCalcOnLoad="1"/>'
    );
    return /<workbookPr[^>]*codeName=/.test(s)
      ? s
      : s.replace(
          /<workbookPr([^>]*?)(\/?)>/,
          '<workbookPr$1 codeName="ThisWorkbook"$2>'
        );
  });

  zip.remove('xl/calcChain.xml');
  zf('xl/vbaProject.bin', buildVba(statusUrl));

  await rd('[Content_Types].xml', (s) => {
    s = s.replace(/<Override[^>]*calcChain[^>]*\/>/g, '');
    if (!/Extension="bin"/.test(s)) {
      s = s.replace(
        '<Default ',
        '<Default Extension="bin" ContentType="application/vnd.ms-office.vbaProject"/><Default '
      );
    }
    return s.replace(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml',
      'application/vnd.ms-excel.sheet.macroEnabled.main+xml'
    );
  });

  await rd('xl/_rels/workbook.xml.rels', (s) => {
    s = s
      .replace(/<Relationship [^>]*calcChain[^>]*\/>/g, '')
      .replace(
        'http://schemas.openxmlformats.org/office/2006/relationships/vbaProject',
        'http://schemas.microsoft.com/office/2006/relationships/vbaProject'
      );
    return /vbaProject/.test(s)
      ? s
      : s.replace(
          '</Relationships>',
          '<Relationship Id="rIdVba" Type="http://schemas.microsoft.com/office/2006/relationships/vbaProject" Target="vbaProject.bin"/></Relationships>'
        );
  });

  const CN: Record<string, string> = {
    'HITUNG-HITUNGAN DARI ESB': 'Sheet2',
    REPORT: 'Sheet1',
  };
  for (const sh of template.sheets) {
    const cn = CN[sh.name];
    if (!cn) continue;
    await rd(sh.path, (s) =>
      /<sheetPr[^>]*codeName=/.test(s)
        ? s
        : /<sheetPr/.test(s)
          ? s.replace('<sheetPr', '<sheetPr codeName="' + cn + '"')
          : s.replace(/(<worksheet[^>]*>)/, '$1<sheetPr codeName="' + cn + '"/>')
    );
  }

  const mp = template.main;
  const rp = mp.replace('worksheets/', 'worksheets/_rels/') + '.rels';
  const rf = zip.file(rp);
  const rx = rf ? await rf.async('string') : '';
  const dm = /Target="(?:\.\.|\/xl)\/drawings\/([^"]+)"/.exec(rx);

  if (dm) {
    zf('xl/drawings/' + dm[1], DRAW_SO);
  } else {
    zf('xl/drawings/drawingSalin.xml', DRAW_SO);
    zf(
      rp,
      (
        rx ||
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>'
      ).replace(
        '</Relationships>',
        '<Relationship Id="rIdSalin" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawingSalin.xml"/></Relationships>'
      )
    );
    await rd(mp, (s) => {
      if (!/xmlns:r=/.test(s)) {
        s = s.replace(
          /<worksheet\b/,
          '<worksheet xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"'
        );
      }
      return s.replace(
        /<legacyDrawing|<picture|<oleObjects|<controls|<tableParts|<extLst|<\/worksheet>/,
        (m) => '<drawing r:id="rIdSalin"/>' + m
      );
    });
    await rd('[Content_Types].xml', (s) =>
      /drawingSalin\.xml/.test(s)
        ? s
        : s.replace(
            '</Types>',
            '<Override PartName="/xl/drawings/drawingSalin.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/></Types>'
          )
    );
  }

  return zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    mimeType: 'application/vnd.ms-excel.sheet.macroEnabled.12',
  });
}

export async function makeBlankTemplateFile(
  template: SOTemplate,
  statusUrl: string
): Promise<Blob> {
  return makeSOFile(template, {}, {}, statusUrl, { blank: true });
}

const DRAW_SALES = DRAW.replace(
  '<xdr:from><xdr:col>15</xdr:col><xdr:colOff>49496</xdr:colOff><xdr:row>0</xdr:row><xdr:rowOff>314968</xdr:rowOff></xdr:from>',
  '<xdr:from><xdr:col>4</xdr:col><xdr:colOff>114300</xdr:colOff><xdr:row>0</xdr:row><xdr:rowOff>55000</xdr:rowOff></xdr:from>'
)
  .replace(
    '<xdr:to><xdr:col>16</xdr:col><xdr:colOff>174512</xdr:colOff><xdr:row>2</xdr:row><xdr:rowOff>117821</xdr:rowOff></xdr:to>',
    '<xdr:to><xdr:col>5</xdr:col><xdr:colOff>114300</xdr:colOff><xdr:row>1</xdr:row><xdr:rowOff>117821</xdr:rowOff></xdr:to>'
  )
  .replace('<a:off x="13937320" y="314968"/>', '<a:off x="4800000" y="55000"/>');

export async function makeSalesTemplateFile(
  template: SOTemplate,
  statusUrl: string
): Promise<Blob> {
  const zip = await JSZip.loadAsync(template.buf);
  const origFile = zip.file.bind(zip);
  const zf = (p: string, d: string | Uint8Array) =>
    origFile(p, d, { createFolders: false });

  const mainFile = zip.file(template.main);
  if (!mainFile) throw new Error('Worksheet utama tidak ditemukan.');

  const doc = pd(await mainFile.async('string'));
  const sstFile = zip.file('xl/sharedStrings.xml');
  const sstDoc = sstFile ? pd(await sstFile.async('string')) : null;
  const sstList = sstDoc ? sstOf(sstDoc) : [];
  let sstChanged = false;

  const ensureSharedString = (text: string): number => {
    const idx = sstList.indexOf(text);
    if (idx >= 0) return idx;
    const newIdx = sstList.length;
    sstList.push(text);
    if (sstDoc) {
      const root = sstDoc.documentElement;
      const si = sstDoc.createElementNS(NS, 'si');
      const t = sstDoc.createElementNS(NS, 't');
      t.textContent = text;
      si.appendChild(t);
      root.appendChild(si);
      const prevCount = parseInt(root.getAttribute('count') || '0', 10);
      root.setAttribute('count', String(prevCount + 1));
      root.setAttribute('uniqueCount', String(sstList.length));
      sstChanged = true;
    }
    return newIdx;
  };

  // Rebuild sheetData cleanly:
  // - Drop giant merged "STOCK OPNAME" title banner rows above the header
  // - Drop empty trailing rows (e.g. rows 35..1001)
  // - Row 1 = Header (No, Product Name, Unit, Penjualan ESB)
  // - Rows 2..33 = All 32 items (including #31 Bungkus Dimsum / Sushi & #32 Bungkus Mie / Rice Bowl)
  const sheetData = doc.getElementsByTagNameNS(NS, 'sheetData')[0];
  const allRows = Array.from(doc.getElementsByTagNameNS(NS, 'row'));
  const headerIdx = allRows.findIndex(
    (r) => norm(ct(cellMap(r).B, sstList)) === 'PRODUCT NAME'
  );
  if (headerIdx < 0 || !sheetData) {
    throw new Error('Baris judul "Product Name" tidak ditemukan.');
  }

  const rebuiltRows: Element[] = [];
  const existingNames = new Set<string>();
  let sampleDataRowEl: Element | null = null;
  let styA = '12';
  let styB = '13';
  let styC = '12';
  let styD = '17';

  // Row 1: Header
  const srcHeader = allRows[headerIdx];
  const hm = cellMap(srcHeader);
  const newHeader = srcHeader.cloneNode(false) as Element;
  newHeader.setAttribute('r', '1');
  newHeader.setAttribute('spans', '1:4');
  for (const [col, srcCell] of [
    ['A', hm.A],
    ['B', hm.B],
    ['C', hm.F],
    ['D', hm.K],
  ] as [string, Element | undefined][]) {
    if (!srcCell) continue;
    const cell = srcCell.cloneNode(true) as Element;
    cell.setAttribute('r', col + '1');
    newHeader.appendChild(cell);
  }
  rebuiltRows.push(newHeader);

  // Rows 2..N: Non-empty data rows from template
  let outRowNum = 1;
  for (let i = headerIdx + 1; i < allRows.length; i++) {
    const srcRow = allRows[i];
    const m = cellMap(srcRow);
    const nameTxt = norm(ct(m.B, sstList));
    if (!nameTxt) continue;
    existingNames.add(nameTxt);

    outRowNum += 1;
    const newRow = srcRow.cloneNode(false) as Element;
    newRow.setAttribute('r', String(outRowNum));
    newRow.setAttribute('spans', '1:4');

    const mapping: [string, Element | undefined, boolean][] = [
      ['A', m.A, false],
      ['B', m.B, false],
      ['C', m.F, false],
      ['D', m.K, true],
    ];
    for (const [col, srcCell, clearValue] of mapping) {
      const cell = srcCell
        ? (srcCell.cloneNode(true) as Element)
        : doc.createElementNS(NS, 'c');
      cell.setAttribute('r', col + outRowNum);
      if (clearValue) {
        while (cell.firstChild) cell.removeChild(cell.firstChild);
        cell.removeAttribute('t');
        cell.setAttribute('s', styD);
      }
      newRow.appendChild(cell);
    }

    sampleDataRowEl = newRow;
    styA = m.A?.getAttribute('s') || styA;
    styB = m.B?.getAttribute('s') || styB;
    styC = m.F?.getAttribute('s') || styC;
    rebuiltRows.push(newRow);
  }

  // Append items #31 & #32 right after row 31 -> rows 32 & 33
  for (const extra of EXTRA_SALES_ITEMS) {
    if (existingNames.has(norm(extra.name))) continue;
    outRowNum += 1;
    const newRow = sampleDataRowEl
      ? (sampleDataRowEl.cloneNode(false) as Element)
      : doc.createElementNS(NS, 'row');
    newRow.setAttribute('r', String(outRowNum));
    newRow.setAttribute('spans', '1:4');

    const cA = doc.createElementNS(NS, 'c');
    cA.setAttribute('r', 'A' + outRowNum);
    cA.setAttribute('s', styA);
    const vA = doc.createElementNS(NS, 'v');
    vA.textContent = String(extra.no);
    cA.appendChild(vA);

    const cB = doc.createElementNS(NS, 'c');
    cB.setAttribute('r', 'B' + outRowNum);
    cB.setAttribute('s', styB);
    if (sstDoc) {
      cB.setAttribute('t', 's');
      const vB = doc.createElementNS(NS, 'v');
      vB.textContent = String(ensureSharedString(extra.name));
      cB.appendChild(vB);
    } else {
      cB.setAttribute('t', 'inlineStr');
      const isB = doc.createElementNS(NS, 'is');
      const tB = doc.createElementNS(NS, 't');
      tB.textContent = extra.name;
      isB.appendChild(tB);
      cB.appendChild(isB);
    }

    const cC = doc.createElementNS(NS, 'c');
    cC.setAttribute('r', 'C' + outRowNum);
    cC.setAttribute('s', styC);
    if (sstDoc) {
      cC.setAttribute('t', 's');
      const vC = doc.createElementNS(NS, 'v');
      vC.textContent = String(ensureSharedString(extra.unit));
      cC.appendChild(vC);
    } else {
      cC.setAttribute('t', 'inlineStr');
      const isC = doc.createElementNS(NS, 'is');
      const tC = doc.createElementNS(NS, 't');
      tC.textContent = extra.unit;
      isC.appendChild(tC);
      cC.appendChild(isC);
    }

    const cD = doc.createElementNS(NS, 'c');
    cD.setAttribute('r', 'D' + outRowNum);
    cD.setAttribute('s', styD);

    newRow.appendChild(cA);
    newRow.appendChild(cB);
    newRow.appendChild(cC);
    newRow.appendChild(cD);
    rebuiltRows.push(newRow);
  }

  while (sheetData.firstChild) sheetData.removeChild(sheetData.firstChild);
  for (const r of rebuiltRows) sheetData.appendChild(r);

  if (sstDoc && sstChanged) {
    zf('xl/sharedStrings.xml', new XMLSerializer().serializeToString(sstDoc));
  }

  // Update dimension
  const dim = doc.getElementsByTagNameNS(NS, 'dimension')[0];
  if (dim) dim.setAttribute('ref', `A1:F${outRowNum}`);

  // Update selection
  const sel = doc.getElementsByTagNameNS(NS, 'selection')[0];
  if (sel) {
    sel.setAttribute('activeCell', 'D2');
    sel.setAttribute('sqref', 'D2');
  }

  // Update cols to clean unhidden 4-column layout
  const colsEl = doc.getElementsByTagNameNS(NS, 'cols')[0];
  if (colsEl) {
    while (colsEl.firstChild) colsEl.removeChild(colsEl.firstChild);
    const colSpecs: Array<{
      min: string;
      max: string;
      width: string;
      style: string;
      bestFit?: boolean;
      customWidth?: boolean;
    }> = [
      { min: '1', max: '1', width: '4.85546875', style: '21', customWidth: true },
      { min: '2', max: '2', width: '34.42578125', style: '21', bestFit: true, customWidth: true },
      { min: '3', max: '3', width: '14.5', style: '21', bestFit: true, customWidth: true },
      { min: '4', max: '4', width: '15', style: '21', bestFit: true, customWidth: true },
      { min: '5', max: '6', width: '14.42578125', style: '21', customWidth: true },
      { min: '7', max: '16384', width: '12.5703125', style: '21' },
    ];
    for (const spec of colSpecs) {
      const colEl = doc.createElementNS(NS, 'col');
      colEl.setAttribute('min', spec.min);
      colEl.setAttribute('max', spec.max);
      colEl.setAttribute('width', spec.width);
      colEl.setAttribute('style', spec.style);
      if (spec.bestFit) colEl.setAttribute('bestFit', '1');
      if (spec.customWidth) colEl.setAttribute('customWidth', '1');
      colsEl.appendChild(colEl);
    }
  }

  // Remove merged "STOCK OPNAME" title banner completely
  const mergeCells = doc.getElementsByTagNameNS(NS, 'mergeCells')[0];
  if (mergeCells && mergeCells.parentNode) {
    mergeCells.parentNode.removeChild(mergeCells);
  }

  // Never auto-protect sheet in downloaded Template Salles (prevents Error 1004 / Debug on SALIN)
  for (const sp of Array.from(doc.getElementsByTagNameNS(NS, 'sheetProtection'))) {
    sp.parentNode?.removeChild(sp);
  }

  zf(template.main, new XMLSerializer().serializeToString(doc));

  const rd = async (p: string, fn: (s: string) => string) => {
    const f = zip.file(p);
    if (f) zf(p, fn(await f.async('string')));
  };

  await rd('xl/workbook.xml', (s) => {
    s = s
      .replace(/<workbookProtection[^>]*\/>/g, '')
      .replace(/<ext uri="GoogleSheetsCustomDataVersion2">[\s\S]*?<\/ext>/g, '');
    s = s.replace(
      /<calcPr([^>]*?)\s*\/>/,
      (_a, b: string) =>
        '<calcPr' +
        b.replace(/\s*fullCalcOnLoad="[^"]*"/, '') +
        ' fullCalcOnLoad="1"/>'
    );
    return /<workbookPr[^>]*codeName=/.test(s)
      ? s
      : s.replace(
          /<workbookPr([^>]*?)(\/?)>/,
          '<workbookPr$1 codeName="ThisWorkbook"$2>'
        );
  });

  zip.remove('xl/calcChain.xml');
  zip.remove('xl/metadata');
  zf('xl/vbaProject.bin', buildVba(statusUrl, 'sales'));

  await rd('[Content_Types].xml', (s) => {
    s = s
      .replace(/<Override[^>]*calcChain[^>]*\/>/g, '')
      .replace(/<Override[^>]*PartName="\/xl\/metadata"[^>]*\/>/g, '');
    if (!/Extension="bin"/.test(s)) {
      s = s.replace(
        '<Default ',
        '<Default Extension="bin" ContentType="application/vnd.ms-office.vbaProject"/><Default '
      );
    }
    return s.replace(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml',
      'application/vnd.ms-excel.sheet.macroEnabled.main+xml'
    );
  });

  await rd('xl/_rels/workbook.xml.rels', (s) => {
    s = s
      .replace(/<Relationship [^>]*calcChain[^>]*\/>/g, '')
      .replace(/<Relationship [^>]*Target="metadata"[^>]*\/>/g, '')
      .replace(
        'http://schemas.openxmlformats.org/office/2006/relationships/vbaProject',
        'http://schemas.microsoft.com/office/2006/relationships/vbaProject'
      );
    return /vbaProject/.test(s)
      ? s
      : s.replace(
          '</Relationships>',
          '<Relationship Id="rIdVba" Type="http://schemas.microsoft.com/office/2006/relationships/vbaProject" Target="vbaProject.bin"/></Relationships>'
        );
  });

  await rd(template.main, (s) =>
    /<sheetPr[^>]*codeName=/.test(s)
      ? s
      : /<sheetPr/.test(s)
        ? s.replace('<sheetPr', '<sheetPr codeName="Sheet2"')
        : s.replace(/(<worksheet[^>]*>)/, '$1<sheetPr codeName="Sheet2"/>')
  );

  const mp = template.main;
  const rp = mp.replace('worksheets/', 'worksheets/_rels/') + '.rels';
  const rf = zip.file(rp);
  const rx = rf ? await rf.async('string') : '';
  const dm = /Target="(?:\.\.|\/xl)\/drawings\/([^"]+)"/.exec(rx);

  if (dm) {
    zf('xl/drawings/' + dm[1], DRAW_SALES);
  } else {
    zf('xl/drawings/drawingSalin.xml', DRAW_SALES);
    zf(
      rp,
      (
        rx ||
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>'
      ).replace(
        '</Relationships>',
        '<Relationship Id="rIdSalin" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawingSalin.xml"/></Relationships>'
      )
    );
    await rd(mp, (s) => {
      if (!/xmlns:r=/.test(s)) {
        s = s.replace(
          /<worksheet\b/,
          '<worksheet xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"'
        );
      }
      return s.replace(
        /<legacyDrawing|<picture|<oleObjects|<controls|<tableParts|<extLst|<\/worksheet>/,
        (m) => '<drawing r:id="rIdSalin"/>' + m
      );
    });
    await rd('[Content_Types].xml', (s) =>
      /drawingSalin\.xml/.test(s)
        ? s
        : s.replace(
            '</Types>',
            '<Override PartName="/xl/drawings/drawingSalin.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/></Types>'
          )
    );
  }

  return zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    mimeType: 'application/vnd.ms-excel.sheet.macroEnabled.12',
  });
}

export function downloadBlob(filename: string, data: Blob | string) {
  const b = data instanceof Blob ? data : new Blob([data]);
  const url = URL.createObjectURL(b);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(url);
    a.remove();
  }, 5000);
}
