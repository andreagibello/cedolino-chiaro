import http.server, functools
CSP=("default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; "
     "connect-src 'self' blob: data:; media-src 'self' blob: mediastream:; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'")
class H(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Content-Security-Policy", CSP); self.send_header("X-Content-Type-Options","nosniff"); super().end_headers()
    def log_message(self,*a): pass
http.server.ThreadingHTTPServer(("127.0.0.1",8765), functools.partial(H, directory="/home/claude/CedolinoApp/assets")).serve_forever()
