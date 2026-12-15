
from fastapi import APIRouter, UploadFile, File, Form, HTTPException
from pathlib import Path
import shutil
import uuid

from services.bicep_curl_service import analyze_bicep_curl_video
from services.lunge_service import analyze_lunge_video
from services.push_up_service import analyze_push_up_video
from services.squat_service import analyze_squat_video

router = APIRouter()

UPLOAD_DIR = Path(__file__).resolve().parent.parent / "uploads"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

ALLOWED_EXTENSIONS = {".mp4", ".mov", ".avi", ".webm"}
BICEP_CURL_ALIASES = {"bicep_curl", "bicep-curl", "bicep_curls", "bicepcurls"}
LUNGE_ALIASES = {"lunge", "lunges"}
PUSH_UP_ALIASES = {"push_up", "push-up", "push_ups", "push-ups", "pushup", "pushups"}


@router.post("/upload-video")
async def upload_video(
    file: UploadFile = File(...),
    exercise: str = Form(...),
    exerciseType: str | None = Form(None)
):
    extension = Path(file.filename).suffix.lower()

    if extension not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail="Only MP4, MOV, AVI and WEBM videos are allowed"
        )

    exercise_key = (exercise or "").strip().lower()
    if (
        exercise_key != "squat"
        and exercise_key not in BICEP_CURL_ALIASES
        and exercise_key not in LUNGE_ALIASES
        and exercise_key not in PUSH_UP_ALIASES
    ):
        raise HTTPException(
            status_code=400,
            detail=f"Analysis for {exercise} is not implemented yet."
        )

    filename = f"{uuid.uuid4()}{extension}"
    file_path = UPLOAD_DIR / filename

    try:
        with file_path.open("wb") as buffer:
            shutil.copyfileobj(file.file, buffer)

        if exercise_key == "squat":
            result = analyze_squat_video(file_path)
        elif exercise_key in LUNGE_ALIASES:
            result = analyze_lunge_video(file_path)
        elif exercise_key in PUSH_UP_ALIASES:
            result = analyze_push_up_video(file_path)
        else:
            result = analyze_bicep_curl_video(file_path)

        result["filename"] = filename
        result["status"] = "completed"

        return result

    except Exception as e:
        if file_path.exists():
            file_path.unlink()

        raise HTTPException(
            status_code=500,
            detail=f"Video analysis failed: {str(e)}"
        )

    finally:
        await file.close()
