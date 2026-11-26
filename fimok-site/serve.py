"""Локальный сервер для проверки сайта: python3 serve.py → http://localhost:5173
Отдаёт файлы без кэширования, чтобы правки сразу были видны."""
import http.server, os, socketserver

PORT = int(os.environ.get("PORT", 5173))
os.chdir(os.path.dirname(os.path.abspath(__file__)))

class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript", ".glb": "model/gltf-binary", ".m4a": "audio/mp4"}
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

socketserver.TCPServer.allow_reuse_address = True
with socketserver.TCPServer(("", PORT), Handler) as httpd:
    print(f"FIMOK: http://localhost:{PORT}")
    httpd.serve_forever()
