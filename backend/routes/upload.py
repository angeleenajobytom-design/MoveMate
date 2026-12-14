
from fastapi import APIRouter, UploadFile, File, Form, HTTPException
from pathlib import Path
import shutil
import uuid

from services.squat_service import analyze_squat_video

router = APIRouter()

UPLOAD_DIR = Path(__file__).resolve().parent.parent / "uploads"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

ALLOWED_EXTENSIONS = {".mp4", ".mov", ".avi", ".webm"}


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

    if exercise.lower() != "squat":
        raise HTTPException(
            status_code=400,
            detail=f"Analysis for {exercise} is not implemented yet."
        )

    filename = f"{uuid.uuid4()}{extension}"
    file_path = UPLOAD_DIR / filename

    try:
        with file_path.open("wb") as buffer:
            shutil.copyfileobj(file.file, buffer)

        result = analyze_squat_video(file_path)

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
