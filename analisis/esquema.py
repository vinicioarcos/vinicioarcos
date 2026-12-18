"""Esquema de la base de datos de la encuesta de demanda de economistas.

Cada fila es una empresa. Los nombres de columna siguen los códigos de
`encuesta_demanda_economistas_latacunga.md`. Las respuestas se guardan como
texto con las etiquetas exactas de la encuesta.
"""

FUNCIONES = {
    "1": "Estudiar datos económicos del sector",
    "2": "Proyectar tendencias con modelos",
    "3": "Impacto de leyes e impuestos",
    "4": "Explicar impactos a terceros",
    "5": "Revisar proyectos de otros",
    "6": "Costos y márgenes",
    "7": "Evaluar inversiones",
}

SECTORES = [
    "Floricultura", "Lácteos y alimentos", "Agricultura y agroindustria",
    "Manufactura", "Comercio", "Transporte y logística",
    "Servicios financieros", "Turismo y hospedaje", "Construcción",
    "Educación", "Otro",
]
TAMANOS = ["1-9", "10-49", "50-199", "200 o más"]
QUIEN = {
    1: "Nadie", 2: "Dueño o gerente", 3: "Contador",
    4: "Administrador o ing. comercial", 5: "Consultor externo",
    6: "Economista o analista", 7: "Otro",
}
C3_OPC = ["Sí, seguro", "Tal vez", "No"]
C4_OPC = [
    "Empleado a tiempo completo", "Medio tiempo",
    "Contrato por proyecto o consultoría", "Pasante o practicante",
    "No lo incorporaría",
]
C7_OPC = [
    "Menos de 600", "600-899", "900-1 199", "1 200-1 799",
    "1 800 o más", "No lo contrataría",
]
C7_PUNTO_MEDIO = {  # USD mensuales, para estimar un salario de reserva
    "Menos de 600": 500, "600-899": 750, "900-1 199": 1050,
    "1 200-1 799": 1500, "1 800 o más": 2000,
}
C7_EFECTIVA = {"900-1 199", "1 200-1 799", "1 800 o más"}

# Columnas esperadas
COLUMNAS_B_FREC = [f"B{i}_frec" for i in FUNCIONES]
COLUMNAS_B_QUIEN = [f"B{i}_quien" for i in FUNCIONES]
COLUMNAS_C1 = [f"C1_{i}" for i in FUNCIONES]
COLUMNAS_OBLIGATORIAS = (
    ["A1_sector", "A2_tamano", "C2", "C3", "C4", "C7"]
    + COLUMNAS_B_FREC + COLUMNAS_B_QUIEN + COLUMNAS_C1
)
