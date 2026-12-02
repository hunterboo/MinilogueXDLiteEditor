#!/usr/bin/env python3
"""
Build Windows (portable, x64) de minilogue xd Editor Lite.

Ce script :
  1. lit la version depuis package.json (ou celle passee en argument : --version 0.19),
  2. la reporte dans package.json et dans renderer/app.js (const APP_VERSION),
  3. packages l'app avec electron-packager pour win32/x64 (dossier portable,
     pas d'installeur NSIS — identique a ce qui avait ete distribue en v0.18),
  4. zippe le resultat dans dist/MinilogueXDEditorLite_v{version}_win64.zip.

Usage :
  npm install                              (une fois, installe electron + electron-packager)
  python3 build_win.py                     # build avec la version de package.json
  python3 build_win.py --version 0.19      # build en fixant une nouvelle version

Necessite Node/npm et un acces reseau vers le registre npm (electron-packager
telecharge le binaire Electron pour win32/x64 au premier build, puis le met
en cache). Dans l'environnement de developpement (sandbox Claude), ce reseau
n'est pas toujours disponible : le build se fait alors via le workflow GitHub
Actions (.github/workflows/release.yml), qui a un acces reseau complet.
"""
import argparse
import json
import re
import shutil
import subprocess
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
PKG_JSON = ROOT / "package.json"
APP_JS = ROOT / "renderer" / "app.js"
DIST = ROOT / "dist"
APP_NAME = "MinilogueXDEditorLite"
ELECTRON_VERSION = "33.4.5"


def normalize_version(v):
    """Accepte '0.5', 'v0.5', 'V0.5', '0.5.0' et rend 'x.y.z' (rcedit refuse tout autre format : 'V0.5' faisait echouer le build)."""
    m = re.fullmatch(r"[vV]?(\d+)\.(\d+)(?:\.(\d+))?", v.strip())
    if not m:
        sys.exit(f"Version invalide : {v!r} (attendu : 0.5, v0.5 ou 0.5.0).")
    return f"{m.group(1)}.{m.group(2)}.{m.group(3) or 0}"


def read_version():
    return json.loads(PKG_JSON.read_text(encoding="utf-8"))["version"]


def set_version(version):
    pkg = json.loads(PKG_JSON.read_text(encoding="utf-8"))
    pkg["version"] = version
    PKG_JSON.write_text(json.dumps(pkg, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    text = APP_JS.read_text(encoding="utf-8")
    short = version.rsplit(".", 1)[0] if version.count(".") >= 2 and version.endswith(".0") else version
    new_text, n = re.subn(r"const APP_VERSION = '[^']*';", f"const APP_VERSION = '{short}';", text, count=1)
    if n != 1:
        sys.exit("APP_VERSION introuvable dans renderer/app.js — build annule.")
    APP_JS.write_text(new_text, encoding="utf-8")
    print(f"Version fixee a {version} (package.json) / APP_VERSION='{short}' (renderer/app.js)")


def run(cmd):
    print("+", " ".join(cmd))
    subprocess.run(cmd, cwd=ROOT, check=True)


def resolve_bin(pkg_name):
    """Chemin du script CLI d'un package npm, lu depuis son propre package.json
    (champ "bin"), pour ne pas dependre d'un chemin suppose qui varie selon
    les versions ou qui differe entre node_modules/.bin (shim .cmd sous
    Windows, inutilisable directement par subprocess) et le vrai fichier JS."""
    pkg_dir = ROOT / "node_modules" / pkg_name
    manifest = pkg_dir / "package.json"
    if not manifest.exists():
        sys.exit(f"{pkg_name} introuvable dans node_modules : lancez d'abord `npm install`.")
    bin_field = json.loads(manifest.read_text(encoding="utf-8")).get("bin")
    if isinstance(bin_field, dict):
        bin_rel = bin_field.get(pkg_name) or next(iter(bin_field.values()))
    elif isinstance(bin_field, str):
        bin_rel = bin_field
    else:
        sys.exit(f"{pkg_name} : pas de champ \"bin\" dans son package.json.")
    cli = pkg_dir / bin_rel
    if not cli.exists():
        sys.exit(f"{pkg_name} : fichier CLI introuvable ({cli}).")
    return cli


def package_app():
    cli = resolve_bin("electron-packager")
    out_dir = DIST / "pack"
    if out_dir.exists():
        shutil.rmtree(out_dir)
    # On appelle directement le cli.js via node plutot que le shim node_modules/.bin
    # (sur Windows c'est un .cmd, pas un .exe : subprocess ne peut l'executer sans
    # passer par un shell, ce qui pose d'autres problemes de parsing des arguments).
    cmd = [
        "node", str(cli),
        ".", APP_NAME,
        "--platform=win32", "--arch=x64",
        f"--electron-version={ELECTRON_VERSION}",
        f"--out={out_dir}",
        "--overwrite",
        "--ignore=^/dist($|/)", "--ignore=^/build_win\\.py$", "--ignore=^/\\.github($|/)",
        "--app-copyright=minilogue xd Editor Lite",
    ]
    icon = ROOT / "build" / "icon.ico"
    if icon.exists():
        cmd.append(f"--icon={icon}")
    run(cmd)
    produced = out_dir / f"{APP_NAME}-win32-x64"
    if not produced.exists():
        sys.exit(f"Dossier attendu introuvable : {produced}")
    return produced


def zip_result(folder, version):
    DIST.mkdir(exist_ok=True)
    zip_path = DIST / f"{APP_NAME}_v{version}_win64.zip"
    if zip_path.exists():
        zip_path.unlink()
    root_in_zip = f"{APP_NAME}"
    with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as z:
        for f in folder.rglob("*"):
            if f.is_file():
                z.write(f, Path(root_in_zip) / f.relative_to(folder))
    print(f"Build termine : {zip_path} ({zip_path.stat().st_size / 1e6:.1f} Mo)")
    return zip_path


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--version", help="Fixe la version (ex: 0.19) avant de builder")
    ap.add_argument("--skip-package", action="store_true", help="Rezippe sans repackager (debug)")
    args = ap.parse_args()

    version = normalize_version(args.version or read_version())
    if args.version:
        set_version(version)

    if args.skip_package:
        produced = DIST / "pack" / f"{APP_NAME}-win32-x64"
    else:
        produced = package_app()
    zip_result(produced, version)


if __name__ == "__main__":
    main()
