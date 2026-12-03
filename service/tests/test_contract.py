"""Pruebas del contrato de la API (las mismas que corre el profesor, más algunas de borde)."""
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app import app

SAMPLES = Path(__file__).resolve().parent.parent / "samples"
AUTH = ("test", "test-pass")


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


def _post(client, name, auth=AUTH):
    with open(SAMPLES / name, "rb") as f:
        return client.post("/predict", files={"file": (name, f, "image/jpeg")}, auth=auth)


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
    assert body["modo"] == "b"


def test_predict_requiere_auth(client):
    assert _post(client, "machete_ok.jpg", auth=None).status_code == 401


def _check_contract(body):
    assert body["verdict"] in ("OK", "DEFECTO")
    assert 0.0 <= body["confidence"] <= 1.0
    assert body["mode"] == "b"
    assert isinstance(body["detections"], list)
    w, h = body["image_size"]
    assert isinstance(w, int) and isinstance(h, int)
    assert isinstance(body["inference_ms"], (int, float))
    for d in body["detections"]:
        x, y, bw, bh = d["bbox"]
        assert all(isinstance(v, int) for v in d["bbox"])
        assert 0 <= x and 0 <= y and x + bw <= w + 1 and y + bh <= h + 1
        assert 0.0 <= d["score"] <= 1.0
        assert "label" not in d  # solo en modo c


def test_predict_ok(client):
    r = _post(client, "machete_ok.jpg")
    assert r.status_code == 200
    body = r.json(); _check_contract(body)
    assert body["verdict"] == "OK" and body["detections"] == []


def test_predict_defecto(client):
    r = _post(client, "machete_defecto_sintetico.jpg")
    assert r.status_code == 200
    body = r.json(); _check_contract(body)
    assert body["verdict"] == "DEFECTO" and len(body["detections"]) == 1


def test_predict_archivo_no_imagen(client):
    r = client.post("/predict", files={"file": ("x.txt", b"hola", "text/plain")}, auth=AUTH)
    assert r.status_code == 400


def test_predict_image_devuelve_jpeg(client):
    with open(SAMPLES / "machete_ok.jpg", "rb") as f:
        r = client.post("/predict/image", files={"file": ("a.jpg", f, "image/jpeg")}, auth=AUTH)
    assert r.status_code == 200 and r.headers["content-type"] == "image/jpeg"
    assert r.headers["x-verdict"] == "OK"


def test_feedback_qa(client):
    body = _post(client, "machete_ok.jpg").json()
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
    assert r.status_code == 200 and "Inspección de rectitud" in r.text


def test_docs_apagados(client):
    for ruta in ("/docs", "/redoc", "/openapi.json"):
        assert client.get(ruta).status_code == 404


def test_samples_requiere_auth(client):
    assert client.get("/samples").status_code == 401
    assert "machete_ok.jpg" in client.get("/samples", auth=AUTH).json()
    assert client.get("/samples/..%2Fapp.py", auth=AUTH).status_code == 404
