const GITHUB_STATUS_URL =
  'https://raw.githubusercontent.com/storewizzmie-dev/SO-WM/main/status.txt';
const GITHUB_API_TIME_URL =
  'https://api.github.com/repos/storewizzmie-dev/SO-WM';

const LS_LOCK_KEY = 'so_wm_gate_lock';
const LS_LAST_DATE_KEY = 'so_wm_gate_last';
const DEFAULT_EXPIRY_ISO = '2027-02-01';

export interface GateCheckResult {
  ok: boolean;
  reason?: string;
  serverDateWib?: string;
  expiryDate?: string;
}

function toWibYmd(utcMs: number): { iso: string; num: number } {
  const wib = new Date(utcMs + 7 * 60 * 60 * 1000);
  const y = wib.getUTCFullYear();
  const m = wib.getUTCMonth() + 1;
  const d = wib.getUTCDate();
  const iso = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  return { iso, num: y * 10000 + m * 100 + d };
}

function parseIsoToNum(iso: string): { iso: string; num: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (y < 2020 || y > 2100 || mo < 1 || mo > 12 || d < 1 || d > 31) {
    return null;
  }
  return { iso: m[0], num: y * 10000 + mo * 100 + d };
}

async function fetchServerUtcMs(): Promise<number | null> {
  // 1. Same-origin HEAD always exposes HTTP Date header without CORS restriction
  try {
    const res = await fetch(
      `${window.location.origin}${window.location.pathname}?_t=${Date.now()}`,
      { method: 'HEAD', cache: 'no-store' }
    );
    const hdr = res.headers.get('date');
    if (hdr) {
      const parsed = Date.parse(hdr);
      if (!Number.isNaN(parsed) && parsed > Date.UTC(2020, 0, 1)) {
        return parsed;
      }
    }
  } catch {
    // Fallback below
  }

  // 2. Fallback: GitHub API exposes X-RateLimit-Reset (Unix seconds of next hour)
  try {
    const res = await fetch(GITHUB_API_TIME_URL, { cache: 'no-store' });
    const reset = res.headers.get('x-ratelimit-reset');
    if (reset) {
      const resetSec = Number(reset);
      if (Number.isFinite(resetSec) && resetSec > 1577836800) {
        return (resetSec - 3600) * 1000;
      }
    }
  } catch {
    // Unable to reach time source
  }

  return null;
}

/**
 * Sistem 3 Pintu (Web Export Verification):
 * - Pintu 1: Cek kunci permanen & anti-rollback di browser storage
 * - Pintu 2: Wajib konek internet -> baca status.txt dari GitHub & tanggal server asli
 * - Pintu 3: Validasi status AKTIF dan bandingkan tanggal server WIB vs batas expired
 */
export async function verifyThreeDoorAccess(): Promise<GateCheckResult> {
  // PINTU 1: Cek kunci permanen
  try {
    if (window.localStorage.getItem(LS_LOCK_KEY) === '1') {
      return {
        ok: false,
        reason:
          'Masa berlaku aplikasi telah berakhir. File tidak dapat diunduh lagi.',
      };
    }
  } catch {
    // Ignore storage restriction
  }

  // PINTU 2: Wajib tersambung internet & ambil status.txt dari GitHub
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      ok: false,
      reason:
        'Koneksi internet diperlukan untuk mengunduh file. Pastikan perangkat terhubung ke internet.',
    };
  }

  let statusBody = '';
  try {
    const nonce = `${Date.now()}${Math.floor(Math.random() * 10000)}`;
    const res = await fetch(`${GITHUB_STATUS_URL}?t=${nonce}`, {
      cache: 'no-store',
    });
    if (res.status === 404) {
      return {
        ok: false,
        reason:
          'File status.txt belum ditemukan di GitHub (storewizzmie-dev/SO-WM) atau akses telah dinonaktifkan.',
      };
    }
    if (!res.ok) {
      return {
        ok: false,
        reason: `Verifikasi akses ke GitHub gagal (HTTP ${res.status}).`,
      };
    }
    statusBody = (await res.text()).replace(/[\r\n]/g, '').trim();
  } catch {
    return {
      ok: false,
      reason:
        'Koneksi internet diperlukan untuk verifikasi akses ke GitHub. Coba lagi saat online.',
    };
  }

  const utcMs = await fetchServerUtcMs();
  if (utcMs == null) {
    return {
      ok: false,
      reason: 'Gagal memverifikasi tanggal server. Coba lagi saat koneksi stabil.',
    };
  }

  // PINTU 3: Validasi status & tanggal server asli vs batas expired
  if (!statusBody) {
    return {
      ok: false,
      reason: 'Akses telah dinonaktifkan.',
    };
  }

  const parts = statusBody.split('|');
  const statusFlag = (parts[0] || '').trim().toUpperCase();
  const parsedExpiry =
    (parts[1] ? parseIsoToNum(parts[1]) : null) ||
    parseIsoToNum(DEFAULT_EXPIRY_ISO)!;

  if (statusFlag !== 'AKTIF') {
    return {
      ok: false,
      reason: 'Akses telah dinonaktifkan oleh pemilik.',
    };
  }

  const serverWib = toWibYmd(utcMs);

  try {
    const lastNum = Number(window.localStorage.getItem(LS_LAST_DATE_KEY) || '0');
    if (lastNum > 0 && serverWib.num < lastNum) {
      return {
        ok: false,
        reason: 'Verifikasi tanggal server tidak valid. Akses ditolak.',
      };
    }
  } catch {
    // Ignore storage restriction
  }

  if (serverWib.num > parsedExpiry.num) {
    try {
      window.localStorage.setItem(LS_LOCK_KEY, '1');
    } catch {
      // Ignore storage restriction
    }
    const expDisplay = parsedExpiry.iso.split('-').reverse().join('-');
    return {
      ok: false,
      reason: `Masa berlaku telah berakhir (${expDisplay}). File tidak dapat diunduh lagi.`,
    };
  }

  try {
    window.localStorage.setItem(LS_LAST_DATE_KEY, String(serverWib.num));
  } catch {
    // Ignore storage restriction
  }

  return {
    ok: true,
    serverDateWib: serverWib.iso,
    expiryDate: parsedExpiry.iso,
  };
}
