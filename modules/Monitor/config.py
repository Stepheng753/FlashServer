import os
import platform

STORAGE_MOUNTS = [
    {"name": "OS Root", "path": "/", "device": "/dev/sda1", "model": "Seagate ST500DM002 (500GB)"},
    {"name": "Dragon-Ball", "path": "/media/NetworkShare/Dragon-Ball", "device": "/dev/sdb1", "model": "HGST HTS541010A9 (1TB)"},
    {"name": "Photos", "path": "/media/NetworkShare/Photos", "device": "/dev/sdc1", "model": "WD WD10JPVX Blue (1TB)"},
    {"name": "CapCut-Videos", "path": "/media/NetworkShare/CapCut-Videos", "device": "/dev/sdd1", "model": "Seagate ST1000LM035 (1TB)"},
    {"name": "TV-Series", "path": "/media/NetworkShare/TV-Series", "device": "/dev/sde2", "model": "WD WD10SPZX Blue (1TB)"},
]

DISK_WARNING_THRESHOLD = 90.0   # Percentage
DISK_CRITICAL_THRESHOLD = 95.0  # Percentage
CPU_TEMP_WARNING = 80.0         # Celsius
RAM_WARNING_THRESHOLD = 90.0    # Percentage

# Checks use container names on the shared Docker network; host.docker.internal is the server itself.
SERVICES_MATRIX = [
    {
        "id": "traefik",
        "name": "Traefik Reverse Proxy",
        "type": "Docker",
        "port": None,
        "check_type": "docker",
        "container": "traefik",
        "description": "HTTPS termination and routing"
    },
    {
        "id": "immich",
        "name": "Immich Photos & Media",
        "type": "Docker",
        "port": 2283,
        "check_url": "http://immich_server:2283/api/server/ping",
        "public_url": "https://pics.stepheng753.com",
        "description": "Immich photo and video backup server"
    },
    {
        "id": "jellyfin",
        "name": "Jellyfin Media Server",
        "type": "Docker",
        "port": 8096,
        "check_url": "http://jellyfin:8096/System/Info/Public",
        "public_url": "https://vids.stepheng753.com",
        "description": "Movie and TV streaming server"
    },
    {
        "id": "qbittorrent",
        "name": "qBittorrent Client",
        "type": "Docker (Gluetun)",
        "port": 9090,
        "check_url": "http://host.docker.internal:9090",
        "public_url": "http://192.168.68.55:9090",
        "description": "Torrent client routed through the VPN container"
    },
    {
        "id": "gluetun",
        "name": "Gluetun VPN Tunnel",
        "type": "Docker",
        "port": None,
        "check_type": "docker",
        "container": "gluetun",
        "description": "Surfshark OpenVPN tunnel for torrents"
    },
    {
        "id": "aiu",
        "name": "AIU Voice & Chat Platform",
        "type": "Docker",
        "port": 3000,
        "check_url": "http://aiu-api:3000",
        "public_url": "https://AIU.stepheng753.com",
        "description": "Real-time voice and chat backend"
    },
    {
        "id": "backend",
        "name": "BackendServer & Calculator",
        "type": "Docker",
        "port": 5000,
        "check_url": "http://127.0.0.1:5000/health",
        "public_url": "https://dev.stepheng753.com",
        "description": "Tutoring billing API, Google Sheets sync and Twilio dispatcher"
    },
    {
        "id": "fablefest",
        "name": "FableFest API",
        "type": "Docker",
        "port": 8000,
        "check_url": "http://fablefest-api:8000/api/health",
        "public_url": "https://fablefest.stepheng753.com",
        "description": "FableFest FastAPI backend"
    },
    {
        "id": "snfclinic",
        "name": "SNF Clinic",
        "type": "Docker",
        "port": 8000,
        "check_url": "http://snfclinic-api:8000/api/health",
        "public_url": "https://snfclinic.stepheng753.com",
        "description": "SNF Clinic FastAPI backend"
    },
    {
        "id": "lms",
        "name": "Crossroads LMS",
        "type": "Docker",
        "port": None,
        "check_type": "docker",
        "container": "lms-web",
        "description": "Crossroads Tutoring learning site",
        "public_url": "https://lms.crossroadstutoring.com"
    },
    {
        "id": "madisonlegal",
        "name": "Madison Legal",
        "type": "Docker",
        "port": None,
        "check_type": "docker",
        "container": "madisonlegal-web",
        "description": "madisonlegal.ai marketing site",
        "public_url": "https://madisonlegal.ai"
    },
    {
        "id": "thanh",
        "name": "Thanh Portfolio",
        "type": "Docker",
        "port": None,
        "check_type": "docker",
        "container": "thanh-web",
        "description": "Thanh portfolio site",
        "public_url": "https://thanh.stepheng753.com"
    },
    {
        "id": "samba",
        "name": "Samba Network Share",
        "type": "Systemd",
        "port": 445,
        "check_type": "tcp",
        "host": "host.docker.internal",
        "public_url": "smb://192.168.68.55/NetworkShare",
        "description": "LAN file sharing for /media/NetworkShare"
    },
    {
        "id": "tailscale",
        "name": "Tailscale Mesh VPN",
        "type": "Systemd",
        "port": 22,
        "check_type": "tcp",
        "host": "100.66.69.41",
        "public_url": "",
        "description": "Encrypted peer-to-peer overlay network"
    }
]

# The crontab writes each job's log inside its module
MODULES_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

CRON_LOGS = [
    {
        "name": "Weekly Pay Calculator",
        "schedule": "Every Monday at 04:00 AM",
        "path": os.path.join(MODULES_DIR, "TutoringCalculator", "logs", "cron.log")
    },
    {
        "name": "Weekly SMS Dispatch",
        "schedule": "Every Monday at 12:00 PM",
        "path": os.path.join(MODULES_DIR, "TutoringCalculator", "logs", "cron.log")
    },
    {
        "name": "Finance Daily Sync",
        "schedule": "Not currently in crontab",
        "path": os.path.join(MODULES_DIR, "Finance", "logs", "cron.log")
    },
    {
        "name": "Recurring Invoices",
        "schedule": "Daily at 02:00 AM",
        "path": os.path.join(MODULES_DIR, "InvoiceGenerator", "logs", "cron.log")
    }
]

# Detection helper
def is_wsl_environment() -> bool:
    """Returns True if running inside a Windows Subsystem for Linux instance."""
    try:
        if os.path.exists("/proc/version"):
            with open("/proc/version", "r") as f:
                content = f.read().lower()
                if "microsoft" in content or "wsl" in content:
                    return True
    except Exception:
        pass
    return "WSL_DISTRO_NAME" in os.environ or "WSL_INTEROP" in os.environ
