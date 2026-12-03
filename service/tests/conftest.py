import os
import sys

SERVICE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, SERVICE)
os.environ.setdefault("API_USER", "test")
os.environ.setdefault("API_PASS", "test-pass")
os.environ.setdefault("LOG_PREDICCIONES", os.path.join(SERVICE, "logs", "test_predicciones.jsonl"))
os.environ.setdefault("LOG_QA", os.path.join(SERVICE, "logs", "test_qa.jsonl"))
