"""Google OAuth: the stored token (JSON) and the authorization-code flow."""
import json
import os

from google.auth.exceptions import RefreshError
from google.auth.transport.requests import Request
from google.oauth2.credentials import Credentials
from google_auth_oauthlib.flow import Flow

from ... import credentials
from . import config

SCOPES = [
    'https://www.googleapis.com/auth/calendar.readonly',
    'https://www.googleapis.com/auth/drive',
    'https://www.googleapis.com/auth/spreadsheets',
    'https://www.googleapis.com/auth/gmail.send',
    'https://www.googleapis.com/auth/gmail.compose'
]
CALLBACK_PATH = '/api/tutoring/oauth/callback'
PUBLIC_HOST = 'dev.stepheng753.com'


def save_token(creds):
    credentials.save('google_token', json.loads(creds.to_json()))


def load_token():
    info = credentials.load('google_token')
    if not info:
        return None
    try:
        return Credentials.from_authorized_user_info(info)
    except ValueError as e:
        print(f"Error loading google_token.json: {e}")
        return None


def get_credentials():
    """Gets valid user credentials from storage or automatically refreshes them."""
    creds = load_token()
    if creds and not creds.valid:
        if creds.expired and creds.refresh_token:
            try:
                creds.refresh(Request())
                save_token(creds)
                print("Google OAuth token refreshed successfully.")
            except RefreshError as e:
                print(f"Token refresh failed: {e}")
                creds = None
        else:
            creds = None
    return creds


def get_redirect_uri(host):
    """The redirect URI matching the OAuth client configuration."""
    if PUBLIC_HOST in (host or '').lower():
        return f'https://{PUBLIC_HOST}{CALLBACK_PATH}'
    return f'http://localhost:5000{CALLBACK_PATH}'


def _flow(redirect_uri, **kwargs):
    if redirect_uri.startswith('http://localhost'):
        os.environ['OAUTHLIB_INSECURE_TRANSPORT'] = '1'
    return Flow.from_client_secrets_file(config.OAUTH_FILE, scopes=SCOPES, redirect_uri=redirect_uri, **kwargs)


def initiate_oauth_flow(redirect_uri, state):
    """Returns (authorization URL, PKCE code verifier)."""
    flow = _flow(redirect_uri)
    auth_url, _ = flow.authorization_url(
        access_type='offline',
        include_granted_scopes='true',
        prompt='consent',
        state=state
    )
    return auth_url, getattr(flow, 'code_verifier', None)


def process_oauth_callback(redirect_uri, authorization_response, state, code_verifier):
    flow = _flow(redirect_uri, state=state, code_verifier=code_verifier)
    flow.fetch_token(authorization_response=authorization_response)
    save_token(flow.credentials)
    return flow.credentials
