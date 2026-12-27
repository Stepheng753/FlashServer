from fastapi.responses import JSONResponse


def reply(content, status: int = 200) -> JSONResponse:
    return JSONResponse(content, status_code=status)
