from fastapi import APIRouter, Depends

from core.security import AuthenticatedUser, get_current_user

m04_router = APIRouter(tags=["M04 Calendar & Scheduling"])


@m04_router.get("/calendar/status")
def m04_status(user: AuthenticatedUser = Depends(get_current_user)) -> dict:
    return {"module": "M04", "status": "scheduled_for_wave_3"}
