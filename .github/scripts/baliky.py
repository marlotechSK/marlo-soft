"""Rozdelí dist/ na ZIP balíky do limitu servera (podľa komprimovanej veľkosti), index.html a service worker idú posledné."""
import os, sys, zipfile, zlib

zdroj, ciel = sys.argv[1], sys.argv[2]
LIMIT = int(sys.argv[3]) if len(sys.argv) > 3 else 1_500_000
POSLEDNE = {"index.html", "sw.js", "registerSW.js", "manifest.webmanifest"}
VYNECHAT = {"api/config.php", "api/config.local.php"}

subory = []
for kor, _, mena in os.walk(zdroj):
    for m in mena:
        cesta = os.path.join(kor, m)
        rel = os.path.relpath(cesta, zdroj).replace(os.sep, "/")
        if rel in VYNECHAT:
            continue
        with open(cesta, "rb") as fh:
            komp = len(zlib.compress(fh.read(), 9)) + 200
        subory.append((rel, cesta, komp))

hlavne = sorted([s for s in subory if s[0] not in POSLEDNE])
koncove = sorted([s for s in subory if s[0] in POSLEDNE])

skupiny, akt, vel = [], [], 0
for s in hlavne:
    if akt and vel + s[2] > LIMIT:
        skupiny.append(akt); akt, vel = [], 0
    akt.append(s); vel += s[2]
if akt:
    skupiny.append(akt)
if koncove:
    skupiny.append(koncove)

os.makedirs(ciel, exist_ok=True)
for i, sk in enumerate(skupiny):
    with zipfile.ZipFile(os.path.join(ciel, f"{i:03d}.zip"), "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for rel, cesta, _ in sk:
            z.write(cesta, rel)
print(f"{len(subory)} súborov v {len(skupiny)} balíkoch")
