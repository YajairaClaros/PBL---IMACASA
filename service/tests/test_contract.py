"""Pruebas del contrato de la API (las mismas que corre el profesor, más algunas de borde)."""
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app import app

SAMPLES = Path(__file__).resolve().parent.parent / "samples"
AUTH = ("test", "test-pass")
PUNTOS = {"torcido", "ondulado", "enconchado", "golpes", "huellas", "poros", "pulido", "quemada"}


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


def _post(client, name, auth=AUTH, vista=None):
    url = "/predict" + (f"?vista={vista}" if vista else "")
    with open(SAMPLES / name, "rb") as f:
        return client.post(url, files={"file": (name, f, "image/jpeg")}, auth=auth)


def test_health_sin_auth(client):
    r = client.get("/health")
    assert r.status_code == 200 and r.json() == {"status": "ok"}


def test_info_requiere_auth(client):
    assert client.get("/info").status_code == 401
    assert client.get("/info", auth=("test", "mala")).status_code == 401


def test_info_con_auth(client):
    r = client.get("/info", auth=AUTH)
    assert r.status_code == 200
    body = r.json()
    for k in ("equipo", "estacion", "version", "modo", "modelo", "timestamp"):
        assert k in body
    assert body["modo"] == "c"
    assert set(body["modelos"]) == {"superior", "lateral", "rectitud"}


def test_predict_requiere_auth(client):
    assert _post(client, "machete_ok.jpg", auth=None).status_code == 401


def _check_contract(body, mode="c"):
    assert body["verdict"] in ("OK", "DEFECTO")
    assert 0.0 <= body["confidence"] <= 1.0
    assert body["mode"] == mode
    assert isinstance(body["detections"], list)
    w, h = body["image_size"]
    assert isinstance(w, int) and isinstance(h, int)
    assert isinstance(body["inference_ms"], (int, float))
    for d in body["detections"]:
        x, y, bw, bh = d["bbox"]
        assert all(isinstance(v, int) for v in d["bbox"])
        assert 0 <= x and 0 <= y and x + bw <= w + 1 and y + bh <= h + 1
        assert 0.0 <= d["score"] <= 1.0
        if mode == "c":
            assert d["label"] in PUNTOS
        else:
            assert "label" not in d


OK = "sup_mesa_03.jpg"  # recorte real del dashboard, hoja buena


def test_predict_ok(client):
    r = _post(client, OK)
    assert r.status_code == 200
    body = r.json(); _check_contract(body)
    assert body["verdict"] == "OK" and body["detections"] == []
    assert set(body["puntos"]) == PUNTOS
    assert body["puntos"]["enconchado"]["estado"] == "pendiente"
    assert body["puntos"]["torcido"]["estado"] == "pendiente"  # se mide en la vista lateral
    assert 0 < body["anomalia_max"] < body["umbral_anomalia"]


@pytest.mark.parametrize("muestra", ["sup_mesa_01.jpg", "sup_mesa_02.jpg", "sup_mesa_03.jpg", "sup_mesa_05.jpg"])
def test_predict_recortes_dashboard_ok(client, muestra):
    assert _post(client, muestra).json()["verdict"] == "OK"


@pytest.mark.parametrize("defecto", ["golpes", "huellas", "poros", "pulido", "quemada"])
def test_predict_superior_cada_defecto(client, defecto):
    body = _post(client, f"sup_{defecto}_sintetico.jpg").json()
    _check_contract(body)
    assert body["verdict"] == "DEFECTO"
    assert defecto in {d["label"] for d in body["detections"]}
    assert body["puntos"][defecto]["estado"] == "defecto"


def test_superior_exige_recorte(client):
    r = _post(client, "machete_ok.jpg")  # foto completa, no recorte
    assert r.status_code == 422 and "recorte" in r.json()["detail"]


def test_predict_lateral(client):
    ok = _post(client, "lateral_recto.jpg", vista="lateral").json()
    _check_contract(ok, mode="b")
    assert ok["verdict"] == "OK" and ok["detections"] == []
    mal = _post(client, "lateral_doblado.jpg", vista="lateral").json()
    _check_contract(mal, mode="b")
    assert mal["verdict"] == "DEFECTO" and len(mal["detections"]) == 1
    t = mal["puntos"]["torcido"]
    assert t["estado"] == "defecto" and t["unidad"] == "mm" and t["valor"] > t["limite"] == 1.0
    assert ok["puntos"]["torcido"]["valor"] < 1.0
    assert mal["puntos"]["ondulado"]["estado"] == "no_medible"


def test_predict_rectitud(client):
    body = _post(client, "machete_defecto_sintetico.jpg", vista="rectitud").json()
    _check_contract(body, mode="b")
    assert body["verdict"] == "DEFECTO" and len(body["detections"]) == 1


def test_predict_vista_invalida(client):
    assert _post(client, "machete_ok.jpg", vista="frontal").status_code == 422


def test_predict_archivo_no_imagen(client):
    r = client.post("/predict", files={"file": ("x.txt", b"hola", "text/plain")}, auth=AUTH)
    assert r.status_code == 400


def test_predict_image_devuelve_jpeg(client):
    with open(SAMPLES / OK, "rb") as f:
        r = client.post("/predict/image", files={"file": ("a.jpg", f, "image/jpeg")}, auth=AUTH)
    assert r.status_code == 200 and r.headers["content-type"] == "image/jpeg"
    assert r.headers["x-verdict"] == "OK"


def test_feedback_qa(client):
    body = _post(client, OK).json()
    r = client.post("/feedback", json={"request_id": body["request_id"], "qa_verdict": "OK"}, auth=AUTH)
    assert r.status_code == 200 and r.json() == {"saved": True}
    assert client.post("/feedback", json={"request_id": "x", "qa_verdict": "TAL VEZ"}, auth=AUTH).status_code == 422


def test_dashboard_requiere_auth(client):
    assert client.get("/").status_code == 401
    r = client.get("/", auth=AUTH)
    assert r.status_code == 200 and "text/html" in r.headers["content-type"]


def test_assets_requiere_auth(client):
    assert client.get("/assets/index.js").status_code == 401
    assert client.get("/assets/..%2F..%2Fapp.py", auth=AUTH).status_code == 404


def test_ui_simple(client):
    assert client.get("/simple").status_code == 401
    r = client.get("/simple", auth=AUTH)
    assert r.status_code == 200 and "Inspección PC08" in r.text


def test_docs_apagados(client):
    for ruta in ("/docs", "/redoc", "/openapi.json"):
        assert client.get(ruta).status_code == 404


def test_samples_requiere_auth(client):
    assert client.get("/samples").status_code == 401
    assert "machete_ok.jpg" in client.get("/samples", auth=AUTH).json()
    assert client.get("/samples/..%2Fapp.py", auth=AUTH).status_code == 404
