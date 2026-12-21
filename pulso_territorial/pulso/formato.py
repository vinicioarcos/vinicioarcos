def usd(x: float) -> str:
    return f"${x / 1e6:,.1f} M".replace(",", " ").replace(".", ",") if abs(x) >= 1e6 else f"${x:,.0f}".replace(",", " ")

def pct(x: float, signo=True) -> str:
    s = f"{x:+.1f} %" if signo else f"{x:.1f} %"
    return s.replace(".", ",").replace("-", "−")

def num(x: float) -> str:
    return f"{x:,.0f}".replace(",", " ")
