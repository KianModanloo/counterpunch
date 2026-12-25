#!/usr/bin/env python3
"""Launch the offline game on a private local port."""
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
import webbrowser

class Game(SimpleHTTPRequestHandler):
    def __init__(self,*args,**kwargs):
        super().__init__(*args,directory=str(Path(__file__).resolve().parent),**kwargs)

    def log_message(self,*args):
        pass

    def end_headers(self):
        self.send_header('Permissions-Policy','camera=(self), microphone=()')
        self.send_header('Cross-Origin-Resource-Policy','same-origin')
        super().end_headers()

if __name__=='__main__':
    try:
        server = ThreadingHTTPServer(('127.0.0.1',8770),Game)
    except OSError:
        server = ThreadingHTTPServer(('127.0.0.1',0),Game)
    with server:
        url=f'http://127.0.0.1:{server.server_port}/'
        print(f'Counterpunch • {url} • Close with Ctrl+C',flush=True)
        webbrowser.open(url)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
