import sys
import os

# Tambahkan folder 'api' ke dalam sys.path agar bisa import data_science
sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
import data_science as ds

app = FastAPI(title="Dorokdok Data Science API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# ==========================================
# ENDPOINT API (KONTRAK FULL-STACK & DS)
# ==========================================

@app.get("/api/py/insights")
def get_insights():
    ctx = ds.make_ctx()
    return ds.build_insights(ctx)

@app.get("/api/py/grafik")
def get_grafik(jenis: str, days: int = None, kategori: str = None, channel: str = None, tipe: str = None, horizon: int = None):
    if jenis not in ds.ALL_JENIS:
        return {'status': 'error', 'pesan': f"jenis tidak dikenal. Pilihan: {ds.ALL_JENIS}"}
    ctx = ds.make_ctx()
    args = ds.chart_args(days=days, kategori=kategori, channel=channel, tipe=tipe or 'semua', horizon=horizon or 14)
    return ds.render_chart(ctx, args, jenis)

@app.get("/api/py/bandingkan")
def get_bandingkan(periode: str = "bulan", days: int = None):
    ctx = ds.make_ctx()
    return ds.bandingkan(ctx, periode, days or 7)

@app.get("/api/py/forecast")
def get_forecast(horizon: int = 14):
    ctx = ds.make_ctx()
    return ds.forecast(ctx, horizon)

@app.get("/api/py/anomali")
def get_anomali(top: int = 10, days: int = None):
    ctx = ds.make_ctx()
    return ds.deteksi_anomali(ctx, top, days)

@app.get("/api/py/kesehatan")
def get_kesehatan():
    ctx = ds.make_ctx()
    hs = ds.health_score(ctx)
    return {**hs, 'peringatan_dini': ds.peringatan_dini(ctx, hs, ds.konsentrasi(ctx.df))}

@app.get("/api/py/breakeven")
def get_breakeven():
    ctx = ds.make_ctx()
    return ds.break_even(ctx)

@app.get("/api/py/kategori")
def get_kategori(nama: str):
    ctx = ds.make_ctx()
    return ds.kategori_detail(ctx, nama)

@app.get("/api/py/karyawan")
def get_karyawan():
    ctx = ds.make_ctx()
    return ds.karyawan_stats(ctx)

@app.get("/api/py/cari")
def get_cari(days: int = None, kategori: str = None, channel: str = None, user: str = None, tipe: str = None, min_nominal: float = None, max_nominal: float = None, urut: str = None, limit: int = 10):
    ctx = ds.make_ctx()
    args = ds.chart_args(days=days, kategori=kategori, channel=channel, tipe=tipe or 'semua')
    args.user = user
    args.min = min_nominal
    args.max = max_nominal
    args.urut = urut or 'terbesar'
    args.limit = limit
    return ds.cari(ctx, args)

@app.get("/api/py/debug")
def get_debug():
    return {
        "base_dir": ds.BASE_DIR,
        "writable_dir": ds.WRITABLE_DIR,
        "csv_path": ds.CSV_PATH,
        "csv_exists": os.path.exists(ds.CSV_PATH),
        "is_vercel": ds.IS_VERCEL,
    }