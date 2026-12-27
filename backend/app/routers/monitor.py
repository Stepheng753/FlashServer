"""System monitoring endpoints."""
from fastapi import APIRouter, Request

from ..responses import reply
from ..services.monitor.checks import get_services_status, run_diagnostics
from ..services.monitor.processes import get_top_processes
from ..services.monitor.system import collect_system_telemetry, get_storage_info

router = APIRouter(prefix="/api/monitoring", tags=["Monitoring"])


@router.get("/system")
def api_system():
    """Returns live hardware specifications and CPU/RAM/Host telemetry."""
    data = collect_system_telemetry()
    return reply(data)


@router.get("/processes")
def api_processes(request: Request):
    """Returns top processes sorted by RAM or CPU utilization."""
    sort_by = request.query_params.get('sort', 'ram').lower()
    try:
        limit = int(request.query_params.get('limit', 10))
    except ValueError:
        limit = 10

    data = get_top_processes(sort_by=sort_by, limit=limit)
    return reply(data)


@router.get("/storage")
def api_storage():
    """Returns live storage mounts and flash-server network shares."""
    return reply(get_storage_info())


@router.get("/services")
def api_services():
    """Returns live health status of all flash-server services and Docker containers."""
    return reply(get_services_status())


@router.get("/diagnostics")
def api_diagnostics():
    """Executes live diagnostic test suite and returns itemized audit."""
    return reply(run_diagnostics())

