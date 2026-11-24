"""python run.py: SUMO desktop; --web: local 3D viewer; --headless: benchmark."""
from __future__ import annotations

import argparse
import asyncio
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import math
from pathlib import Path
import re
import shutil
import subprocess
import sys
import threading
import time
import webbrowser

from simulation import (
    DEFAULT_SCENARIO,
    DEFAULT_SIM_SPEED,
    KINDS,
    ROOT,
    SCENARIO_IDS,
    SCENARIOS,
    SIM_SPEEDS,
    STEP,
    Simulation,
    validate_demand,
    validate_scenario,
    validate_seed,
    validate_sim_speed,
    validate_tls_durations,
    validate_tls_mode,
    validate_tls_phase,
)

SPEED_PACING = {1: (1, STEP), 2: (1, STEP / 2), 4: (2, STEP / 2)}


class PreviewHandler(SimpleHTTPRequestHandler):
    def end_headers(self):
        if self.path.split("?", 1)[0] in ("/", "/index.html", "/map.json"):
            self.send_header("Cache-Control", "no-store")
        super().end_headers()


def desktop(sim):
    import tkinter as tk
    from tkinter import ttk

    window = tk.Tk()
    window.title("Bách–Kinh–Xây · Điều khiển SUMO")
    window.geometry("560x760")
    window.minsize(500, 700)
    frame = ttk.Frame(window, padding=22)
    frame.pack(fill="both", expand=True)
    ttk.Label(frame, text="BÁCH–KINH–XÂY", font=("Segoe UI", 20, "bold")).pack(anchor="w")
    ttk.Label(frame, text="Các trục chính · SUMO + TraCI").pack(anchor="w", pady=(0, 7))
    ttk.Label(frame, text="Lưu lượng giả định", foreground="#996600").pack(anchor="w")
    form = ttk.Frame(frame)
    form.pack(fill="x", pady=18)
    inputs = {}
    for index, (kind, label) in enumerate(zip(KINDS, ("Xe máy / giờ", "Ô tô / giờ", "Người / giờ"))):
        ttk.Label(form, text=label).grid(row=index, column=0, sticky="w", pady=5)
        inputs[kind] = tk.StringVar(value=str(int(sim.demand[kind])))
        ttk.Entry(form, textvariable=inputs[kind], width=18).grid(row=index, column=1, sticky="e")
    seed_var = tk.StringVar(value=str(sim.seed))
    ttk.Label(form, text="Seed (dùng khi đặt lại)").grid(row=3, column=0, sticky="w", pady=5)
    ttk.Entry(form, textvariable=seed_var, width=18).grid(row=3, column=1, sticky="e")
    form.columnconfigure(0, weight=1)
    message = tk.StringVar(value=sim.message)
    stats = tk.StringVar()
    output = tk.StringVar()

    def demand():
        return {kind: float(inputs[kind].get()) for kind in KINDS}

    def action(command):
        try:
            if command in ("start", "reset"):
                seed = validate_seed(int(seed_var.get()))
                parsed = validate_demand(demand())
                if command == "reset":
                    if parsed != sim.demand:
                        sim.set_demand(parsed)
                    sim.reset(seed)
                else:
                    if sim.connection and seed != sim.seed:
                        raise ValueError("Đổi seed bằng nút Về lúc bắt đầu.")
                    if not sim.connection:
                        sim.seed = seed
                    if parsed != sim.demand:
                        sim.set_demand(parsed)
                    sim.start()
            elif command == "pause":
                sim.pause()
            else:
                sim.set_demand(demand())
            message.set(sim.message)
        except (ValueError, OverflowError) as error:
            message.set(str(error))
        except Exception as error:
            sim.fail(error)
            message.set(sim.message)
        refresh()

    def choose_scenario(name):
        for kind, value in SCENARIOS[name]["demand"].items():
            inputs[kind].set(str(int(value)))
        try:
            sim.set_scenario(name, smooth=True)
            message.set(sim.message)
        except (ValueError, OverflowError) as error:
            message.set(str(error))
        except Exception as error:
            sim.fail(error)
            message.set(sim.message)
        refresh()

    def choose_speed(speed):
        try:
            sim.set_sim_speed(speed)
        except ValueError as error:
            message.set(str(error))
        refresh()

    scenarios_frame = ttk.Frame(frame)
    scenarios_frame.pack(fill="x")
    for sid in SCENARIO_IDS:
        ttk.Button(
            scenarios_frame,
            text=SCENARIOS[sid]["label"],
            command=lambda sid=sid: choose_scenario(sid),
        ).pack(side="left", expand=True, fill="x", padx=2)
    speeds_frame = ttk.Frame(frame)
    speeds_frame.pack(fill="x", pady=(6, 0))
    for speed in SIM_SPEEDS:
        ttk.Button(
            speeds_frame,
            text=f"x{speed}",
            command=lambda speed=speed: choose_speed(speed),
        ).pack(side="left", expand=True, fill="x", padx=2)
    ttk.Button(frame, text="Áp dụng lưu lượng", command=lambda: action("set_demand")).pack(fill="x", pady=10)
    buttons = ttk.Frame(frame)
    buttons.pack(fill="x")
    for command, label in (("start", "Chạy / Tiếp tục"), ("pause", "Tạm dừng"), ("reset", "Về lúc bắt đầu")):
        ttk.Button(buttons, text=label, command=lambda command=command: action(command)).pack(side="left", expand=True, fill="x", padx=2)
    ttk.Separator(frame).pack(fill="x", pady=15)
    ttk.Label(frame, textvariable=stats, font=("Segoe UI", 11), justify="left").pack(anchor="w")
    ttk.Label(frame, textvariable=message, wraplength=480, foreground="#705300").pack(anchor="w", pady=12)
    ttk.Label(frame, text="Mức nhập là tổng toàn mạng. Về 0 dừng lượt mới; xe chờ vào mạng vẫn tiếp tục.", wraplength=480).pack(anchor="w")
    ttk.Label(frame, textvariable=output, wraplength=480, foreground="#555555").pack(anchor="w", pady=10)

    def refresh():
        state = sim.snapshot()
        m = state["metrics"]
        active = m["active"]
        scen_label = SCENARIOS[state["scenario"]]["label"]
        trans = state.get("transition")
        trans_text = f" · Chuyển cảnh {int(trans['progress'] * 100)}%" if trans else ""
        stats.set(f"Thời gian: {state['simTime']:.1f} s · {state['status']} · {scen_label} · x{state['simSpeed']}{trans_text}\n"
                  f"Đang chạy: {active['motorcycle']} xe máy · {active['car']} ô tô · {active['pedestrian']} người\n"
                  f"Chờ vào mạng: {m['pending']} · Đã vào / 60 giây: {m['insertedLast60']}\n"
                  f"Xe dừng: {m['halting']} · Tốc độ TB: {m['meanSpeed'] * 3.6:.1f} km/h\n"
                  f"Đã phát: {m['issued']['motorcycle']} xe máy · {m['issued']['car']} ô tô · {m['issued']['pedestrian']} người")
        if sim.run_dir:
            output.set(f"Kết quả: {sim.run_dir}")

    def tick():
        started = time.perf_counter()
        steps, interval = SPEED_PACING.get(sim.sim_speed, (1, STEP))
        if sim.status == "running":
            if sim.process and sim.process.poll() is not None:
                sim.close()
                sim.message = "Đã đóng cửa sổ SUMO."
                message.set(sim.message)
            else:
                try:
                    for _ in range(steps):
                        if sim.status != "running":
                            break
                        sim.step()
                except Exception as error:
                    sim.fail(error)
                    message.set(sim.message)
        refresh()
        window.after(max(1, int((interval - (time.perf_counter() - started)) * 1000)), tick)

    def shutdown():
        sim.close()
        window.destroy()

    window.protocol("WM_DELETE_WINDOW", shutdown)
    window.bind("<Return>", lambda event: action("set_demand"))
    window.after(200, lambda: action("start"))
    window.after(400, tick)
    window.mainloop()


def handle_command(sim, data):
    if not isinstance(data, dict):
        raise ValueError("Lệnh phải là một JSON object.")
    command = data.get("command")
    if command not in ("start", "pause", "resume", "reset", "set_demand", "set_scenario", "set_speed", "set_tls"):
        raise ValueError("Lệnh không được hỗ trợ.")
    # Validate the entire command before applying any of it.
    scenario = validate_scenario(data["scenario"]) if "scenario" in data else None
    demand = validate_demand(data["demand"]) if "demand" in data else None
    seed = validate_seed(data["seed"]) if "seed" in data else sim.seed
    has_speed = ("simSpeed" in data) or ("speed" in data)
    sim_speed = None
    if "simSpeed" in data:
        sim_speed = validate_sim_speed(data["simSpeed"])
    if "speed" in data:
        alt_speed = validate_sim_speed(data["speed"])
        if sim_speed is None:
            sim_speed = alt_speed

    tls_mode = validate_tls_mode(data["mode"]) if "mode" in data else None
    tls_phase = validate_tls_phase(data["phase"]) if "phase" in data else None
    tls_durations = validate_tls_durations(data["durations"], base=sim.tls_durations) if "durations" in data else None

    if command == "set_demand" and demand is None:
        raise ValueError("Thiếu demand.")
    if command == "set_scenario" and scenario is None:
        raise ValueError("Thiếu scenario.")
    if command == "set_speed" and not has_speed:
        raise ValueError("Thiếu simSpeed.")
    if command == "set_tls" and tls_mode is None and tls_phase is None and tls_durations is None:
        raise ValueError("Thiếu tham số điều khiển đèn giao thông.")
    if command == "start" and sim.connection and seed != sim.seed:
        raise ValueError("Đổi seed bằng nút Về lúc bắt đầu.")
    if command == "resume" and not sim.connection:
        raise ValueError("Hãy bắt đầu mô phỏng trước.")

    if sim_speed is not None:
        sim.set_sim_speed(sim_speed)
    if command == "set_speed":
        return
    if command == "set_tls":
        sim.set_tls(mode=tls_mode, phase=tls_phase, durations=tls_durations)
        return
    if command == "set_scenario":
        sim.set_scenario(scenario, demand=demand, smooth=True)
        return
    if command == "set_demand":
        sim.set_demand(demand)
        return
    if command == "pause":
        if scenario is not None:
            sim.set_scenario(scenario, demand=demand, smooth=True)
        elif demand is not None:
            sim.set_demand(demand)
        sim.pause()
        return
    if command == "reset":
        if scenario is not None:
            sim.set_scenario(scenario, demand=demand, smooth=False)
        elif demand is not None:
            sim.set_demand(demand)
        sim.reset(seed)
        return
    if command == "start" and not sim.connection:
        sim.seed = seed
        if scenario is not None:
            sim.set_scenario(scenario, demand=demand, smooth=False)
        elif demand is not None:
            sim.set_demand(demand)
    else:
        if scenario is not None:
            sim.set_scenario(scenario, demand=demand, smooth=True)
        elif demand is not None:
            sim.set_demand(demand)
    sim.start()


async def web_server(sim, *, open_browser=True, http_port=5173, ws_port=8765):
    from websockets.asyncio.server import serve, broadcast
    from websockets.exceptions import ConnectionClosed

    dist = ROOT / "web" / "dist"
    index = dist / "index.html"
    src_mtime = max((p.stat().st_mtime for p in (ROOT / "web" / "src").glob("*")), default=0)
    if not index.exists() or index.stat().st_mtime < src_mtime:
        npm = shutil.which("npm.cmd" if sys.platform == "win32" else "npm")
        if not npm:
            raise RuntimeError("Cần Node.js để build web. Chạy npm --prefix web ci và npm --prefix web run build.")
        if not (ROOT / "web" / "node_modules").exists():
            subprocess.run([npm, "--prefix", str(ROOT / "web"), "ci"], check=True)
        subprocess.run([npm, "--prefix", str(ROOT / "web"), "run", "build"], check=True)
    # The network builder updates map geometry independently of the Vite bundle.
    shutil.copy2(ROOT / "web" / "public" / "map.json", dist / "map.json")
    handler = partial(PreviewHandler, directory=str(dist))
    http = ThreadingHTTPServer(("127.0.0.1", http_port), handler)
    http_thread = threading.Thread(target=http.serve_forever, daemon=True)
    http_thread.start()
    clients = set()
    lock = asyncio.Lock()

    def encoded_state():
        return json.dumps(sim.snapshot(), ensure_ascii=False, allow_nan=False)

    async def connection(websocket):
        clients.add(websocket)
        try:
            await websocket.send(encoded_state())
            async for message in websocket:
                try:
                    data = json.loads(message)
                    async with lock:
                        await asyncio.to_thread(handle_command, sim, data)
                        payload = encoded_state()
                    broadcast(clients, payload)
                except (ValueError, TypeError, KeyError) as error:
                    await websocket.send(json.dumps({"type": "error", "message": str(error)}, ensure_ascii=False))
                except Exception as error:
                    async with lock:
                        sim.fail(error)
                        payload = encoded_state()
                    broadcast(clients, payload)
        except ConnectionClosed:
            pass
        finally:
            clients.discard(websocket)

    try:
        async with serve(connection, "127.0.0.1", ws_port,
                         origins=[None, re.compile(rf"https?://(localhost|127\.0\.0\.1):{http_port}")],
                         max_size=4096):
            url = f"http://127.0.0.1:{http_port}" + (f"?wsPort={ws_port}" if ws_port != 8765 else "")
            print(f"Web 3D: {url}  |  WebSocket: ws://127.0.0.1:{ws_port}", flush=True)
            if open_browser:
                webbrowser.open(url)
            while True:
                started = time.perf_counter()
                steps, tick = SPEED_PACING.get(sim.sim_speed, (1, STEP))
                if sim.status == "running":
                    async with lock:
                        for _ in range(steps):
                            if sim.status != "running":
                                break
                            try:
                                await asyncio.to_thread(sim.step)
                            except Exception as error:
                                sim.fail(error)
                                break
                if clients:
                    broadcast(clients, encoded_state())
                await asyncio.sleep(max(0.001, tick - (time.perf_counter() - started)))
    finally:
        sim.close()
        http.shutdown()
        http.server_close()


def main():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description="Bách–Kinh–Xây: SUMO desktop và web 3D cục bộ")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--web", action="store_true", help="Mở web 3D trên localhost:5173")
    mode.add_argument("--headless", action="store_true", help="Chạy nhanh không giao diện để kiểm tra")
    parser.add_argument("--no-browser", action="store_true", help="Không tự mở trình duyệt")
    parser.add_argument("--http-port", type=int, default=5173, help="Cổng HTTP cho --web")
    parser.add_argument("--ws-port", type=int, default=8765, help="Cổng WebSocket cho --web")
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--scenario", choices=SCENARIO_IDS, default=DEFAULT_SCENARIO)
    parser.add_argument("--speed", type=int, choices=SIM_SPEEDS, default=DEFAULT_SIM_SPEED)
    parser.add_argument("--duration", type=float, default=1800, help="Số giây mô phỏng cho --headless")
    args = parser.parse_args()
    if not math.isfinite(args.duration) or args.duration <= 0:
        parser.error("duration phải hữu hạn và lớn hơn 0")
    if not (ROOT / "sumo" / "pilot.sumocfg").exists():
        subprocess.run([sys.executable, str(ROOT / "scripts" / "build_network.py")], check=True)
    sim = Simulation(gui=not (args.web or args.headless), seed=args.seed, scenario=args.scenario, sim_speed=args.speed)
    try:
        if args.headless:
            sim.start()
            while sim.sim_time + 1e-8 < args.duration:
                sim.step()
            sim.close()
            print((sim.run_dir / "summary.json").read_text(encoding="utf-8"))
            print(f"Kết quả: {sim.run_dir}")
        elif args.web:
            asyncio.run(web_server(sim, open_browser=not args.no_browser, http_port=args.http_port, ws_port=args.ws_port))
        else:
            desktop(sim)
    except KeyboardInterrupt:
        pass
    finally:
        sim.close()


if __name__ == "__main__":
    main()
