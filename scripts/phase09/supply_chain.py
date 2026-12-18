import hashlib
import json
import sys
from pathlib import Path

root = Path(sys.argv[1])
out = Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)
lock = json.loads(Path("build/provenance/phase00-lock.json").read_text())
def digest(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()
for key, field in (("sourceRegistry", "sourceRegistrySha256"), ("baselineRegistry", "baselineRegistrySha256")):
    assert digest(Path(lock["reference"][key])) == lock["reference"][field], key
files = [{"path": p.relative_to(root).as_posix(), "sha256": digest(p), "bytes": p.stat().st_size}
         for p in sorted(root.rglob("*")) if p.is_file()]
assert any(f["path"].endswith("lilypond.wasm") for f in files)
notices = [{"path": p.as_posix(), "sha256": digest(p)} for p in sorted(Path("licenses").rglob("*")) if p.is_file()]
assert notices and Path("LICENSE").is_file()
report = {"scope": "staged distribution file inventory; not linked-component SBOM",
          "files": files, "noticeCandidates": notices,
          "sourceLock": digest(Path("build/provenance/phase00-lock.json")),
          "gates": {"fileInventory": "PASS", "linkedComponentSBOM": "BLOCKED",
                    "knownVulnerabilityReview": "NOT RUN", "correspondingSource": "BLOCKED",
                    "licenseCompliance": "BLOCKED", "storeReview": "NOT RUN"},
          "releaseAllowed": False}
(out / "supply-chain.json").write_text(json.dumps(report, indent=2) + "\n")
print("Inventory verified; binary release remains blocked.")

# Source-candidate SBOM: never assert that every source is linked.
registry = json.loads(Path(lock["reference"]["sourceRegistry"]).read_text())
components = []
for item in registry["sources"] + registry["additionalInputs"]:
    c = {"type": "library", "name": item["name"],
         "properties": [{"name": "lilyforge:role", "value": item["role"]},
                        {"name": "lilyforge:linkage", "value": "unverified"}],
         "licenses": [{"license": {"name": item["license"]}}]}
    if item.get("version"):
        c["version"] = item["version"]
    if item.get("sha256"):
        c["hashes"] = [{"alg": "SHA-256", "content": item["sha256"]}]
    components.append(c)
(out / "source-candidates.cdx.json").write_text(json.dumps({
    "bomFormat": "CycloneDX", "specVersion": "1.5", "version": 1,
    "metadata": {"component": {"type": "application", "name": "lilypond-wasm"}},
    "components": components}, indent=2) + "\n")
