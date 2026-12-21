"""Todas las cifras del informe se calculan aquí, en Python."""
import warnings

import pandas as pd
from statsmodels.tsa.holtwinters import ExponentialSmoothing

from .datos import SECTORES


def serie_mensual(df: pd.DataFrame, canton: str, ciiu: str | None = None) -> pd.Series:
    d = df[df.canton == canton]
    if ciiu:
        d = d[d.ciiu == ciiu]
    s = d.groupby(["anio", "mes"]).ventas_usd.sum()
    s.index = pd.PeriodIndex([f"{a}-{m:02d}" for a, m in s.index], freq="M")
    return s.sort_index()


def variacion_interanual(s: pd.Series, meses: int = 3) -> float:
    """Ventas de los últimos `meses` frente al mismo tramo del año anterior (%)."""
    act, ant = s.iloc[-meses:].sum(), s.iloc[-meses - 12:-12].sum()
    return float((act / ant - 1) * 100)


def pronostico(s: pd.Series, h: int = 3) -> pd.Series:
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        m = ExponentialSmoothing(s.astype(float), trend="add", seasonal="mul",
                                 seasonal_periods=12).fit()
    return m.forecast(h)


def desvio_vs_tendencia(s: pd.Series, meses: int = 3) -> float:
    """% de diferencia entre lo observado y lo que pronosticaba el modelo
    ajustado solo con datos anteriores a esos `meses`."""
    prev, real = s.iloc[:-meses], s.iloc[-meses:]
    pron = pronostico(prev, meses)
    return float((real.sum() / pron.sum() - 1) * 100)


def indicadores(df: pd.DataFrame, canton: str) -> dict:
    total = serie_mensual(df, canton)
    filas = []
    for cod, nombre in SECTORES.items():
        s = serie_mensual(df, canton, cod)
        filas.append({
            "ciiu": cod, "sector": nombre,
            "ventas_3m_usd": float(s.iloc[-3:].sum()),
            "var_interanual_pct": variacion_interanual(s),
            "desvio_tendencia_pct": desvio_vs_tendencia(s),
        })
    ranking = pd.DataFrame(filas).sort_values("ventas_3m_usd", ascending=False)
    ranking["participacion_pct"] = ranking.ventas_3m_usd / ranking.ventas_3m_usd.sum() * 100
    pron = pronostico(total, 3)
    alertas = ranking[ranking.desvio_tendencia_pct.abs() >= 5]
    return {
        "canton": canton,
        "ultimo_mes": str(total.index[-1]),
        "ventas_3m_usd": float(total.iloc[-3:].sum()),
        "var_interanual_pct": variacion_interanual(total),
        "ranking": ranking.reset_index(drop=True),
        "pronostico": pron,
        "alertas": alertas.reset_index(drop=True),
        "serie": total,
    }
