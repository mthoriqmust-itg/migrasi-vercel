import sys
import os
import traceback

sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
import data_science as ds

app = FastAPI(title="Dorokdok Data Science API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# Tangkap semua error supaya traceback kelihatan di browser (JSON), bukan cuma "Internal Server Error"
@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    return JSONResponse(
        status_code=200,
        content={
            "status": "error",
            "type": type(exc).__name__,
            "pesan": str(exc),
            "path": str(request.url.path),
            "traceback": traceback.format_exc(),
        },
    )

@app.get("/api/py/debug")
def get_debug():
    info = {}
    try:
        info["cwd"] = os.getcwd()
        info["base_dir"] = ds.BASE_DIR
        info["writable_dir"] = ds.WRITABLE_DIR
        info["csv_path"] = ds.CSV_PATH
        info["csv_exists"] = os.path.exists(ds.CSV_PATH)
        info["is_vercel"] = ds.IS_VERCEL
        info["mplconfigdir"] = os.environ.get("MPLCONFIGDIR")
        info["list_base_dir"] = os.listdir(ds.BASE_DIR) if os.path.exists(ds.BASE_DIR) else []
        api_sub = os.path.join(ds.BASE_DIR, "api")
        info["list_api_sub"] = os.listdir(api_sub) if os.path.exists(api_sub) else []
        info["list_cwd"] = os.listdir(os.getcwd()) if os.path.exists(os.getcwd()) else []
        if os.path.exists(ds.CSV_PATH):
            info["csv_size"] = os.path.getsize(ds.CSV_PATH)
            with open(ds.CSV_PATH, "r", encoding="utf-8", errors="replace") as f:
                info["csv_head"] = [f.readline().strip() for _ in range(3)]
    except Exception as e:
        info["debug_error"] = str(e)
        info["traceback"] = traceback.format_exc()
    return info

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