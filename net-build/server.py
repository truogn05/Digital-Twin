"""Local HTTP + JSON REST API server for the net-build visual SUMO route editor.

Run:
    python net-build/server.py
    python net-build/server.py --port 8787 --no-browser
"""
from __future__ import annotations

import argparse
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import mimetypes
from pathlib import Path
import sys
import threading
from urllib.parse import unquote, urlparse
import webbrowser

NET_BUILD_DIR = Path(__file__).resolve().parent
if str(NET_BUILD_DIR) not in sys.path:
    sys.path.insert(0, str(NET_BUILD_DIR))

from route_compiler import RouteEngine  # noqa: E402

EDITOR_DIR = NET_BUILD_DIR / "editor"
MAX_BODY_BYTES = 16 * 1024 * 1024


def make_handler(engine: RouteEngine, lock: threading.Lock):
    class NetBuildHandler(BaseHTTPRequestHandler):
        def log_message(self, fmt, *args):
            sys.stdout.write(f"[net-build] {self.address_string()} - {fmt % args}\n")
            sys.stdout.flush()

        def _send_bytes(self, status: int, content_type: str, data: bytes, extra_headers: dict | None = None):
            self.send_response(status)
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(len(data)))
            self.send_header("Cache-Control", "no-store")
            if extra_headers:
                for k, v in extra_headers.items():
                    self.send_header(k, v)
            self.end_headers()
            self.wfile.write(data)

        def _send_json(self, status: int, payload: dict):
            raw = json.dumps(payload, ensure_ascii=False).encode("utf-8")
            self._send_bytes(status, "application/json; charset=utf-8", raw)

        def _read_json(self) -> dict:
            length = int(self.headers.get("Content-Length", "0"))
            if length < 0 or length > MAX_BODY_BYTES:
                raise ValueError("Payload quá lớn hoặc không hợp lệ.")
            body = self.rfile.read(length) if length else b"{}"
            data = json.loads(body.decode("utf-8"))
            if not isinstance(data, dict):
                raise ValueError("JSON body phải là object.")
            return data

        def do_GET(self):
            parsed = urlparse(self.path)
            path = parsed.path

            try:
                if path == "/api/state":
                    with lock:
                        snapshot = engine.build_network_snapshot()
                        workspace = engine.load_or_init_workspace()
                        history = engine.list_history()
                        status = engine.sync_status()
                    self._send_json(HTTPStatus.OK, {
                        "snapshot": snapshot,
                        "workspace": workspace,
                        "history": history,
                        "status": status,
                    })
                    return

                if path == "/api/export-xml":
                    with lock:
                        if not engine.custom_xml_path.exists():
                            engine.load_or_init_workspace()
                        data = engine.custom_xml_path.read_bytes()
                    self._send_bytes(
                        HTTPStatus.OK,
                        "application/xml; charset=utf-8",
                        data,
                        {"Content-Disposition": 'attachment; filename="custom_routes.xml"'},
                    )
                    return

                if path == "/api/export-preview-rou":
                    with lock:
                        if not engine.preview_rou_path.exists():
                            ws = engine.load_or_init_workspace()
                            engine.save_workspace(ws, create_history=False)
                        data = engine.preview_rou_path.read_bytes()
                    self._send_bytes(
                        HTTPStatus.OK,
                        "application/xml; charset=utf-8",
                        data,
                        {"Content-Disposition": 'attachment; filename="preview.rou.xml"'},
                    )
                    return

                if path.startswith("/api/history/"):
                    fname = unquote(path[len("/api/history/"):])
                    if "/" in fname or "\\" in fname or ".." in fname or not fname.endswith(".xml"):
                        self._send_json(HTTPStatus.BAD_REQUEST, {"error": "Tên file lịch sử không hợp lệ."})
                        return
                    target = (engine.history_dir / fname).resolve()
                    if target.parent != engine.history_dir.resolve() or not target.exists():
                        self._send_json(HTTPStatus.NOT_FOUND, {"error": "Không tìm thấy file lịch sử."})
                        return
                    with lock:
                        ws = engine.xml_text_to_workspace(target.read_text(encoding="utf-8"))
                    self._send_json(HTTPStatus.OK, {"workspace": ws, "name": fname})
                    return

                # Static editor assets
                rel = "index.html" if path in ("/", "") else path.lstrip("/")
                if ".." in rel or "\\" in rel:
                    self._send_json(HTTPStatus.FORBIDDEN, {"error": "Đường dẫn không hợp lệ."})
                    return
                file_path = (EDITOR_DIR / rel).resolve()
                if not str(file_path).startswith(str(EDITOR_DIR.resolve())) or not file_path.is_file():
                    self._send_json(HTTPStatus.NOT_FOUND, {"error": f"Không tìm thấy: {path}"})
                    return
                ctype, _ = mimetypes.guess_type(str(file_path))
                if not ctype:
                    ctype = "application/octet-stream"
                if ctype.startswith("text/") or ctype in ("application/javascript", "application/json"):
                    ctype += "; charset=utf-8"
                self._send_bytes(HTTPStatus.OK, ctype, file_path.read_bytes())
            except Exception as err:
                self._send_json(HTTPStatus.INTERNAL_SERVER_ERROR, {"error": str(err)})

        def do_POST(self):
            path = urlparse(self.path).path
            try:
                data = self._read_json()

                if path == "/api/solve-waypoints":
                    with lock:
                        res = engine.solve_waypoints(
                            str(data.get("kind", "")),
                            list(data.get("waypoints") or []),
                            subkind=str(data.get("subkind", "")),
                        )
                    self._send_json(HTTPStatus.OK, res)
                    return

                if path == "/api/solve-single-road":
                    with lock:
                        res = engine.solve_single_road(
                            str(data.get("kind", "")),
                            edge_id=data.get("edgeId"),
                            way_id=data.get("wayId"),
                            scope=str(data.get("scope", "way")),
                            direction=str(data.get("direction", "forward")),
                            subkind=str(data.get("subkind", "")),
                        )
                    self._send_json(HTTPStatus.OK, res)
                    return

                if path == "/api/reverse-route":
                    with lock:
                        res = engine.reverse_route(
                            str(data.get("kind", "")),
                            list(data.get("edges") or []),
                            subkind=str(data.get("subkind", "")),
                        )
                    self._send_json(HTTPStatus.OK, res)
                    return

                if path == "/api/snap-arrow":
                    with lock:
                        res = engine.snap_arrow_to_route(
                            str(data.get("kind", "")),
                            list(data.get("points") or []),
                            max_dist=float(data.get("maxDist", 42.0)),
                        )
                    self._send_json(HTTPStatus.OK, res)
                    return

                if path == "/api/validate":
                    ws = data.get("workspace")
                    if not isinstance(ws, dict):
                        raise ValueError("Thiếu trường workspace.")
                    with lock:
                        res = engine.validate_workspace(ws, run_sumo=bool(data.get("runSumo", False)))
                    self._send_json(HTTPStatus.OK, res)
                    return

                if path == "/api/save":
                    ws = data.get("workspace")
                    if not isinstance(ws, dict):
                        raise ValueError("Thiếu trường workspace.")
                    with lock:
                        res = engine.save_workspace(ws, create_history=True)
                        res["history"] = engine.list_history()
                    self._send_json(HTTPStatus.OK, res)
                    return

                if path == "/api/apply":
                    ws = data.get("workspace")
                    if not isinstance(ws, dict):
                        raise ValueError("Thiếu trường workspace.")
                    with lock:
                        res = engine.apply_to_project(ws, run_sumo_validate=bool(data.get("runSumo", False)))
                        res["history"] = engine.list_history()
                    self._send_json(HTTPStatus.OK, res)
                    return

                if path == "/api/restore-original":
                    with lock:
                        res = engine.restore_original_project()
                    self._send_json(HTTPStatus.OK, res)
                    return

                if path == "/api/reset-from-project":
                    keep_ann = bool(data.get("keepAnnotations", True))
                    with lock:
                        fresh = engine.workspace_from_project_routes()
                        if keep_ann and engine.custom_xml_path.exists():
                            cur = engine.load_or_init_workspace()
                            fresh["pointNotes"] = cur.get("pointNotes", [])
                            fresh["wayNotes"] = cur.get("wayNotes", [])
                            fresh["sketchArrows"] = cur.get("sketchArrows", [])
                    self._send_json(HTTPStatus.OK, {"workspace": fresh})
                    return

                if path == "/api/import-xml":
                    xml_text = data.get("xmlText", "")
                    if not isinstance(xml_text, str) or not xml_text.strip():
                        raise ValueError("Nội dung XML rỗng.")
                    with lock:
                        ws = engine.xml_text_to_workspace(xml_text)
                    self._send_json(HTTPStatus.OK, {"workspace": ws})
                    return

                self._send_json(HTTPStatus.NOT_FOUND, {"error": f"Endpoint không tồn tại: {path}"})
            except ValueError as err:
                self._send_json(HTTPStatus.BAD_REQUEST, {"error": str(err)})
            except Exception as err:
                self._send_json(HTTPStatus.INTERNAL_SERVER_ERROR, {"error": str(err)})

    return NetBuildHandler


def create_server(host: str = "127.0.0.1", port: int = 8787, engine: RouteEngine | None = None):
    eng = engine or RouteEngine()
    eng.build_network_snapshot()
    eng.load_or_init_workspace()
    lock = threading.Lock()
    return ThreadingHTTPServer((host, port), make_handler(eng, lock)), eng


def main():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description="net-build visual SUMO route editor server")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8787)
    parser.add_argument("--no-browser", action="store_true", help="Không tự mở trình duyệt")
    args = parser.parse_args()

    server, eng = create_server(args.host, args.port)
    actual_port = server.server_address[1]
    url = f"http://{args.host}:{actual_port}"
    print(f"net-build Route Editor: {url}", flush=True)
    print(f"XML lưu trữ (Save): {eng.custom_xml_path}", flush=True)
    print("Nhấn Ctrl+C để dừng server.", flush=True)
    if not args.no_browser:
        webbrowser.open(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.shutdown()
        server.server_close()


if __name__ == "__main__":
    main()
