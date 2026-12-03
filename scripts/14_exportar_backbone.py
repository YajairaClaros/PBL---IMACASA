"""Exporta el extractor de características de PatchCore (ResNet-18 preentrenada en ImageNet) a ONNX.

PatchCore no entrena la red: usa sus capas intermedias (layer2 y layer3) como descriptor de cada
parche de la imagen. Se exporta una sola vez con PyTorch; el servicio corre el .onnx con
onnxruntime, así la imagen de Docker no necesita PyTorch.

Uso (requiere torch y torchvision, solo en la máquina que exporta):
  pip install torch torchvision --index-url https://download.pytorch.org/whl/cpu
  python scripts/14_exportar_backbone.py
Escribe service/models/patchcore_resnet18.onnx (~11 MB).
"""
from __future__ import annotations

from pathlib import Path

import torch
import torchvision

SALIDA = Path(__file__).resolve().parents[1] / "service" / "models" / "patchcore_resnet18.onnx"


class Extractor(torch.nn.Module):
    def __init__(self) -> None:
        super().__init__()
        r = torchvision.models.resnet18(weights=torchvision.models.ResNet18_Weights.IMAGENET1K_V1)
        self.tronco = torch.nn.Sequential(r.conv1, r.bn1, r.relu, r.maxpool, r.layer1)
        self.layer2, self.layer3 = r.layer2, r.layer3

    def forward(self, x):
        f2 = self.layer2(self.tronco(x))
        return f2, self.layer3(f2)


def main() -> None:
    m = Extractor().eval()
    x = torch.randn(1, 3, 224, 1024)
    torch.onnx.export(m, x, str(SALIDA), input_names=["imagen"], output_names=["layer2", "layer3"],
                      dynamic_axes={"imagen": {2: "alto", 3: "ancho"}, "layer2": {2: "a2", 3: "w2"},
                                    "layer3": {2: "a3", 3: "w3"}},
                      opset_version=17, dynamo=False)
    print(f"{SALIDA.relative_to(SALIDA.parents[2])}: {SALIDA.stat().st_size / 1e6:.1f} MB")


if __name__ == "__main__":
    main()
