import sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).parent.parent))
from pulso import datos
from pulso.analisis import indicadores
from pulso.redaccion import narrativa_plantilla, verificar_cifras

def test_flujo_completo_y_cifras_verificadas():
    df = datos.generar_muestra()
    ind = indicadores(df, "Latacunga")
    texto = narrativa_plantilla(ind)
    assert verificar_cifras(texto, ind) == []
    assert verificar_cifras(texto + " Creció 99,9 %.", ind) == ["99,9 %"]

def test_alerta_comercio_latacunga():
    ind = indicadores(datos.generar_muestra(), "Latacunga")
    assert "Comercio" in set(ind["alertas"].sector)
