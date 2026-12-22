"""Local-only document processor. Phase 4 implementation placeholder."""
from fastapi import FastAPI
app = FastAPI(title="PrintFlow document processor")
@app.get("/health")
def health(): return {"status": "ready", "phase": 4, "message": "Processing endpoints are not enabled yet."}
