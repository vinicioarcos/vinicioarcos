"""Datos SINTÉTICOS: salario por hora y escolaridad. No describen ninguna población real."""
import numpy as np

rng = np.random.default_rng(2026)
n = 200
escolaridad = rng.integers(6, 21, size=n)
log_salario = 0.60 + 0.085 * escolaridad + rng.normal(0, 0.35, size=n)

X = np.column_stack([np.ones(n), escolaridad])
beta = np.linalg.lstsq(X, log_salario, rcond=None)[0]
residuos = log_salario - X @ beta
ee = np.sqrt(np.diag(residuos @ residuos / (n - 2) * np.linalg.inv(X.T @ X)))
r2 = 1 - residuos @ residuos / np.sum((log_salario - log_salario.mean()) ** 2)

for nombre, b, e in zip(["constante", "escolaridad"], beta, ee):
    print(f"{nombre:12s} coef={b:.4f}  ee={e:.4f}  t={b / e:.2f}")
print(f"R2={r2:.4f}  n={n}")
