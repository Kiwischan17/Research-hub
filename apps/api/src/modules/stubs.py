from fastapi import APIRouter, Depends

from core.security import AuthenticatedUser, get_current_user

m01_router = APIRouter(tags=["M01 Research Library"])
m04_router = APIRouter(tags=["M04 Calendar & Scheduling"])
m05_router = APIRouter(tags=["M05 Notification Center"])
m06_router = APIRouter(tags=["M06 Global Search"])


@m01_router.get("/library/status")
def m01_status(user: AuthenticatedUser = Depends(get_current_user)) -> dict:
    return {"module": "M01", "status": "foundation_ready"}


@m04_router.get("/calendar/status")
def m04_status(user: AuthenticatedUser = Depends(get_current_user)) -> dict:
    return {"module": "M04", "status": "foundation_ready"}


@m05_router.get("/notifications/status")
def m05_status(user: AuthenticatedUser = Depends(get_current_user)) -> dict:
    return {"module": "M05", "status": "foundation_ready"}


@m06_router.get("/search/status")
def m06_status(user: AuthenticatedUser = Depends(get_current_user)) -> dict:
    return {"module": "M06", "status": "foundation_ready"}
