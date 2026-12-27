"""Regenera src/demo/datos.json ejecutando regresion_demo.py. Requiere numpy y matplotlib."""
import base64
import contextlib
import io
import json
import runpy
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt

raiz = Path(__file__).resolve().parents[1]
codigo = raiz / "scripts" / "regresion_demo.py"
salida = io.StringIO()
with contextlib.redirect_stdout(salida):
    r = runpy.run_path(str(codigo))

fig, ax = plt.subplots(figsize=(6, 3.6), dpi=130)
ax.scatter(r["escolaridad"], r["log_salario"], s=12, color="#1d4f8b", alpha=0.55)
xs = [6, 20]
ax.plot(xs, [r["beta"][0] + r["beta"][1] * x for x in xs], color="#a82a26")
ax.set_xlabel("Años de escolaridad")
ax.set_ylabel("Logaritmo del salario por hora")
ax.set_title("Datos sintéticos (semilla 2026)")
ax.spines[["top", "right"]].set_visible(False)
fig.tight_layout()
png = io.BytesIO()
fig.savefig(png, format="png", metadata={"Software": None})

datos = {
    "codigo": codigo.read_text(encoding="utf-8"),
    "salida": salida.getvalue(),
    "filas": [
        [nombre, f"{b:.4f}", f"{e:.4f}", f"{b / e:.2f}"]
        for nombre, b, e in zip(["Constante", "Escolaridad"], r["beta"], r["ee"])
    ],
    "r2": f"{r['r2']:.4f}",
    "n": r["n"],
    "figura": "data:image/png;base64," + base64.b64encode(png.getvalue()).decode(),
}
(raiz / "src" / "demo" / "datos.json").write_text(json.dumps(datos, ensure_ascii=False, indent=1), encoding="utf-8")
print(salida.getvalue())
