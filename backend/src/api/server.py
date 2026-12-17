import uuid        # Generate unique session IDs
import logging     # Application logging
import os          # For environment variable checks
import asyncio     # For demo mode fake latency
from fastapi import FastAPI, HTTPException, Depends, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import APIKeyHeader
from fastapi.responses import JSONResponse
from pydantic import BaseModel, HttpUrl
from typing import List, Optional

from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.util import get_remote_address
from slowapi.errors import RateLimitExceeded
# ↑ Type hints for better code clarity and auto-completion


# ========== STEP 1: LOAD ENVIRONMENT VARIABLES ==========
# CRITICAL: Must happen BEFORE importing modules that need env vars
from dotenv import load_dotenv
load_dotenv(override=True)  
# Reads .env file and sets environment variables
# override=True = .env values replace system environment variables
# Example .env contents:
#   AZURE_SEARCH_KEY=abc123
#   APPLICATIONINSIGHTS_CONNECTION_STRING=InstrumentationKey=...


# ========== STEP 2: INITIALIZE TELEMETRY ==========
from backend.src.api.telemetry import setup_telemetry
setup_telemetry()  
# ☝️ "Activates the sensors" - starts tracking all API activity
# Must happen AFTER load_dotenv() but BEFORE creating FastAPI app


# ========== STEP 3: IMPORT WORKFLOW GRAPH ==========
from backend.src.graph.workflow import app as compliance_graph
# Imports your LangGraph workflow (Indexer → Auditor)
# Renamed to 'compliance_graph' to avoid confusion with FastAPI's 'app'


# ========== STEP 4: CONFIGURE LOGGING ==========
logging.basicConfig(level=logging.INFO)  
# Sets default log level (INFO = important events, not debug spam)

logger = logging.getLogger("api-server")  
# Creates named logger for this module


# ========== STEP 5: CREATE FASTAPI APPLICATION ==========
app = FastAPI(
    title="Brand Guardian AI API",
    description="API for auditing video content against brand compliance rules.",
    version="1.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], # In production, restrict this to the frontend domain
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# --- RATE LIMITER CONFIGURATION ---
limiter = Limiter(key_func=get_remote_address)
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

# --- AUTHENTICATION CONFIGURATION ---
API_KEY_NAME = "X-API-Key"
api_key_header = APIKeyHeader(name=API_KEY_NAME, auto_error=True)

# Mock database mapping API keys to Tenant IDs
# In production, this would be validated against a database or Key Vault
API_KEYS = {
    "dev_key_tenant_a": "tenant_a_id",
    "dev_key_tenant_b": "tenant_b_id"
}

def get_tenant_id(api_key: str = Depends(api_key_header)) -> str:
    """Validates the API key and returns the associated tenant ID."""
    tenant_id = API_KEYS.get(api_key)
    if not tenant_id:
        raise HTTPException(
            status_code=401,
            detail="Invalid or missing API Key"
        )
    return tenant_id
# FastAPI automatically creates:
# - Interactive docs at http://localhost:8000/docs
# - OpenAPI schema at http://localhost:8000/openapi.json


# ========== STEP 6: DEFINE DATA MODELS (PYDANTIC) ==========

# --- REQUEST MODEL ---
class AuditRequest(BaseModel):
    """
    Defines the expected structure of incoming API requests.
    
    Pydantic validates that:
    - The request contains a 'video_url' field
    - The value is a string (not int, list, etc.)
    
    Example valid request:
    {
        "video_url": "https://youtu.be/abc123"
    }
    
    Example invalid request (raises 422 error):
    {
        "video_url": 12345  ← Not a string!
    }
    """
    video_url: HttpUrl  # Enforces valid HTTP/HTTPS URL structure to prevent SSRF


# --- NESTED MODEL ---
class ComplianceIssue(BaseModel):
    """
    Defines the structure of a single compliance violation.
    
    Used inside AuditResponse to represent each violation found.
    """
    category: str      # Example: "Misleading Claims"
    severity: str      # Example: "CRITICAL"
    description: str   # Example: "Absolute guarantee detected at 00:32"
    timestamp: Optional[str] = None  # "m:ss" where it happens, if the model gave one
    evidence: Optional[str] = None   # exact quote that triggered it


# --- RESPONSE MODEL ---
class AuditResponse(BaseModel):
    """
    Defines the structure of API responses.
    
    FastAPI uses this to:
    1. Validate the response before sending (catches bugs)
    2. Auto-generate API documentation (shows users what to expect)
    3. Provide type hints for frontend developers
    
    Example response:
    {
        "session_id": "ce6c43bb-c71a-4f16-a377-8b493502fee2",
        "video_id": "vid_ce6c43bb",
        "status": "FAIL",
        "final_report": "Video contains 2 critical violations...",
        "compliance_results": [
            {
                "category": "Misleading Claims",
                "severity": "CRITICAL",
                "description": "Absolute guarantee at 00:32"
            }
        ]
    }
    """
    session_id: str                           # Unique audit session ID
    video_id: str                             # Shortened video identifier
    status: str                               # PASS or FAIL
    final_report: str                         # AI-generated summary
    compliance_results: List[ComplianceIssue] # List of violations (can be empty)
    mode: str = "live"                        # "live" or "demo" (DEMO_MODE canned answer)
    duration: Optional[float] = None          # video length in seconds
    transcript_segments: List[dict] = []      # [{"start", "end", "text"}] from Whisper
    ocr_frames: List[dict] = []               # [{"t", "frame", "text"}] from OCR
    rules_used: List[dict] = []               # retrieved rules: {"source", "page", "excerpt"}
    errors: List[str] = []


def demo_response(session_id: str, video_id: str) -> dict:
    """Canned audit returned when DEMO_MODE=true (no video download, no LLM)."""
    seg = [
        (0, 4, "Hey guys, so I've been using this for two weeks"),
        (4, 9, "and honestly my skin has never looked better."),
        (9, 15, "It has hyaluronic acid and vitamin C,"),
        (15, 20, "and it absorbs really fast."),
        (20, 27, "Link's in my bio, use code GLOW20."),
        (27, 32, "I'm not kidding about this one."),
        (32, 40, "It's guaranteed to clear your skin in seven days."),
        (40, 45, "Seriously, go try it."),
    ]
    return {
        "session_id": session_id,
        "video_id": video_id,
        "mode": "demo",
        "status": "FAIL",
        "duration": 45.0,
        "final_report": (
            "This video contains two compliance issues requiring immediate attention. "
            "A performance guarantee claim at 0:32 lacks the substantiation disclosure FTC rules require. "
            "The sponsored content label does not appear within the first three seconds, as YouTube's ad policies require."
        ),
        "compliance_results": [
            {"category": "Unsubstantiated performance claim", "severity": "CRITICAL", "timestamp": "0:32",
             "evidence": "It's guaranteed to clear your skin in seven days.",
             "description": "A guaranteed result is claimed with no substantiation or disclosure (FTC 16 CFR 255.1(a))."},
            {"category": "Sponsorship label too late", "severity": "WARNING", "timestamp": "0:03",
             "evidence": "\"Paid partnership\" first detected at 0:06",
             "description": "Paid partnership must be disclosed clearly at the start; the label first appears at 0:06."},
        ],
        "transcript_segments": [{"start": a, "end": b, "text": t} for a, b, t in seg],
        "ocr_frames": [
            {"t": 6.0, "frame": 2, "text": "Paid partnership"},
            {"t": 30.0, "frame": 6, "text": "GUARANTEED RESULTS IN 7 DAYS"},
        ],
        "rules_used": [
            {"source": "1001a-influencer-guide-508_1.pdf", "page": None,
             "excerpt": "Endorsements must reflect the honest opinions of the endorser and may not convey any "
                        "representation that would be deceptive if made directly by the advertiser."},
            {"source": "youtube-ad-specs.pdf", "page": None,
             "excerpt": "Paid product placements must be disclosed clearly at the start of the video."},
        ],
        "errors": [],
    }


# ========== STEP 7: DEFINE MAIN ENDPOINT ==========
@app.post("/audit", response_model=AuditResponse)
@limiter.limit("5/minute")
async def audit_video(request: Request, audit_req: AuditRequest, tenant_id: str = Depends(get_tenant_id)):
    """
    Main API endpoint that triggers the compliance audit workflow.
    
    HTTP Method: POST
    URL: http://localhost:8000/audit
    
    Request Body:
    {
        "video_url": "https://youtu.be/abc123"
    }
    
    Response: AuditResponse object (defined above)
    
    Process:
    1. Generate unique session ID
    2. Prepare input for LangGraph workflow
    3. Invoke the graph (Indexer → Auditor)
    4. Return formatted results
    """
    
    # ========== GENERATE SESSION ID ==========
    session_id = str(uuid.uuid4())  
    # Creates unique ID like: "ce6c43bb-c71a-4f16-a377-8b493502fee2"
    
    video_id_short = f"vid_{session_id[:8]}"  
    # Takes first 8 characters: "vid_ce6c43bb"
    # Easier to reference in logs/UI than full UUID
    
    # ========== LOG INCOMING REQUEST ==========
    logger.info(f"Received Audit Request: {audit_req.video_url} (Session: {session_id})")
    # Example output: "Received Audit Request: https://youtu.be/abc (Session: ce6c43bb...)"

    # ========== PREPARE GRAPH INPUT ==========
    initial_inputs = {
        "tenant_id": tenant_id,          # Injected from Auth middleware
        "video_url": str(audit_req.video_url),  # From the API request (cast HttpUrl to str)
        "video_id": video_id_short,      # Generated ID
        "compliance_results": [],        # Will be populated by Auditor
        "errors": []                     # Tracks any processing errors
    }

    try:
        # ========== DEMO MODE SAFE-GUARD ==========
        # In a portfolio deployment, this ensures zero API costs and instant results.
        if os.getenv("DEMO_MODE", "false").lower() == "true":
            logger.info(f"DEMO MODE ENABLED: Bypassing LangGraph for Session {session_id}")
            
            # Add a slight delay to make the frontend stepper animation believable
            await asyncio.sleep(2)
            
            return AuditResponse(**demo_response(session_id, video_id_short))

        # ========== INVOKE LANGGRAPH WORKFLOW ==========
        # This is the SAME logic from main.py - just wrapped in an API
        final_state = await compliance_graph.ainvoke(initial_inputs)
        # ↑ Async version - doesn't block the server while processing
        
        # ========== MAP GRAPH OUTPUT TO API RESPONSE ==========
        return AuditResponse(
            session_id=session_id,
            video_id=final_state.get("video_id"),  
            # .get() safely retrieves value (None if missing)
            
            status=final_state.get("final_status", "UNKNOWN"),  
            # Defaults to "UNKNOWN" if key doesn't exist
            
            final_report=final_state.get("final_report", "No report generated."),
            
            compliance_results=final_state.get("compliance_results", []),
            # Returns empty list [] if no violations
            duration=(final_state.get("video_metadata") or {}).get("duration"),
            transcript_segments=final_state.get("transcript_segments") or [],
            ocr_frames=final_state.get("ocr_frames") or [],
            rules_used=final_state.get("rules_used") or [],
            errors=final_state.get("errors") or [],
        )
        # FastAPI automatically converts this Pydantic object to JSON

    except Exception as e:
        # ========== ERROR HANDLING ==========
        logger.error(f"Audit Failed: {str(e)}")  
        # Log the error for debugging
        
        raise HTTPException(
            status_code=500,  # 500 = Internal Server Error
            detail=f"Workflow Execution Failed: {str(e)}"
            # Returns this error message to the client
        )
        # Example error response:
        # {
        #     "detail": "Workflow Execution Failed: YouTube download error"
        # }


# ========== STEP 8: HEALTH CHECK ENDPOINT ==========
@app.get("/health")
# ↑ GET request at http://localhost:8000/health
def health_check():
    """
    Simple endpoint to verify the API is running.
    
    Used by:
    - Load balancers (to check if server is alive)
    - Monitoring systems (uptime checks)
    - Developers (quick test that server started)
    
    Example usage:
    curl http://localhost:8000/health
    
    Response:
    {
        "status": "healthy",
        "service": "Brand Guardian AI"
    }
    """
    return {"status": "healthy", "service": "Brand Guardian AI"}
    # FastAPI automatically converts dict to JSON response


# ========== STEP 9: RUN INSTRUCTIONS ==========
# To run locally:
#   uv run uvicorn backend.src.api.server:app --reload
#
# Command breakdown:
#   uv run          = Run with UV package manager
#   uvicorn         = ASGI server (async, like Gunicorn)
#   backend.src.api.server:app = Python path to FastAPI app object
#   --reload        = Auto-restart on code changes (dev mode only)
#
# Access points:
#   API Docs:  http://localhost:8000/docs
#   Health:    http://localhost:8000/health
#   Main API:  POST http://localhost:8000/audit
#
# Request Flow:
#   1. Browser  →  POST /audit  {"video_url": "https://youtu.be/..."}
#   2. FastAPI validates AuditRequest model (HttpUrl enforced)
#   3. SlowAPI checks rate limit (5/min per IP)
#   4. get_tenant_id() validates X-API-Key header
#   5. DEMO_MODE=true?  →  instant mock response (no Azure)
#   6. DEMO_MODE=false? →  compliance_graph.ainvoke() runs LangGraph
#      START → indexer (yt-dlp + Azure VI) → auditor (RAG + GPT-4o) → END
#   7. AuditResponse serialized to JSON and returned to client
#   8. Azure Monitor captures request trace (if connection string set)