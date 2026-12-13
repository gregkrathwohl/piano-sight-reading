#!/usr/bin/env python3
"""Collects timing reports from the game over the local Wi-Fi.

The game is served over HTTPS, so this server is HTTPS too, with a self-signed
certificate made on first run. On the tablet, open https://<this Mac's IP>:8443 once
and choose "Proceed" so Chrome trusts it; after that, reports arrive here.

Reports are saved as JSON files in ../reports/ (one per round).
"""
import base64, json, os, ssl, subprocess, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

HERE = os.path.dirname(os.path.abspath(__file__))
REPORTS = os.path.join(HERE, '..', 'reports')
CERT = os.path.join(HERE, '.cert')
PORT = 8443


class Handler(BaseHTTPRequestHandler):
    def cors(self):
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'POST, GET, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'content-type')
        self.send_header('Access-Control-Allow-Private-Network', 'true')

    def do_OPTIONS(self):
        self.send_response(204)
        self.cors()
        self.end_headers()

    def do_GET(self):
        self.send_response(200)
        self.cors()
        self.send_header('Content-Type', 'text/html; charset=utf-8')
        self.end_headers()
        self.wfile.write(b'<h1 style="font-family:sans-serif">Report server is running. You can go back to the game.</h1>')

    def do_POST(self):
        body = self.rfile.read(int(self.headers.get('Content-Length') or 0))
        try:
            data = json.loads(body)
        except ValueError:
            self.send_response(400); self.cors(); self.end_headers(); return
        os.makedirs(REPORTS, exist_ok=True)
        name = time.strftime('%Y-%m-%d_%H-%M-%S') + '.json'
        # A microphone report carries the round's sound: save it beside the JSON to listen to.
        if isinstance(data, dict) and data.get('audio'):
            ext = 'webm' if 'webm' in (data.get('mime') or 'webm') else 'ogg'
            with open(os.path.join(REPORTS, name[:-5] + '.' + ext), 'wb') as f:
                f.write(base64.b64decode(data.pop('audio')))
        with open(os.path.join(REPORTS, name), 'w') as f:
            json.dump(data, f, indent=1)
        print('saved', name, flush=True)
        self.send_response(204)
        self.cors()
        self.end_headers()

    def log_message(self, *args):
        pass


def make_cert():
    os.makedirs(CERT, exist_ok=True)
    key, crt = os.path.join(CERT, 'key.pem'), os.path.join(CERT, 'cert.pem')
    if not os.path.exists(crt):
        subprocess.run(['openssl', 'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '825',
                        '-subj', '/CN=piano-report-server', '-keyout', key, '-out', crt],
                       check=True, capture_output=True)
    return crt, key


if __name__ == '__main__':
    crt, key = make_cert()
    ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    ctx.load_cert_chain(crt, key)
    server = ThreadingHTTPServer(('0.0.0.0', PORT), Handler)
    server.socket = ctx.wrap_socket(server.socket, server_side=True)
    print(f'Report server on https://<this Mac>:{PORT}, saving to {os.path.abspath(REPORTS)}', flush=True)
    server.serve_forever()
