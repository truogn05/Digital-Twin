"""Acceptance check for an already running, disposable web demo server.

Resets its simulation twice and leaves it paused; never starts or stops a server.
"""
from __future__ import annotations

import argparse
import json
import time
from urllib.request import urlopen

from websockets.exceptions import InvalidStatus
from websockets.sync.client import connect


DEMAND = {"motorcycle": 1200, "car": 300, "pedestrian": 600}


def check(http_url, ws_url):
    print("WARNING: this check resets the target demo session twice and leaves it paused.", flush=True)
    with urlopen(http_url.rstrip("/") + "/map.json", timeout=10) as response:
        network_id = json.load(response)["networkId"]
    assert isinstance(network_id, str) and network_id, "map.json needs a networkId"
    try:
        with connect(ws_url, origin="https://invalid.example", open_timeout=5):
            raise AssertionError("WebSocket accepted an untrusted Origin")
    except InvalidStatus as error:
        assert error.response.status_code == 403, error

    with connect(ws_url, origin=http_url.rstrip("/"), open_timeout=10) as socket:
        def receive(timeout=20):
            message = json.loads(socket.recv(timeout=timeout))
            if message.get("type") == "state":
                assert message.get("networkId") == network_id, "HTTP map and SUMO network differ"
            return message

        def until(predicate, timeout=20):
            deadline = time.monotonic() + timeout
            while time.monotonic() < deadline:
                message = receive(max(.01, deadline - time.monotonic()))
                assert message.get("type") != "error", message
                if message.get("type") == "state":
                    assert message["status"] != "error", message.get("message")
                    if predicate(message):
                        return message
            raise AssertionError("Timed out waiting for the expected simulation state")

        def send(command, **values):
            socket.send(json.dumps({"command": command, **values}))

        def observe_departures(command):
            send(command, seed=42, demand=DEMAND, scenario="normal", simSpeed=1)
            until(lambda state: state["status"] == "running" and state["simTime"] <= .2)
            first = {}

            def observed(state):
                for kind, count in state["metrics"]["issued"].items():
                    if count and kind not in first:
                        first[kind] = state["simTime"]
                return state["simTime"] >= 12.2

            state = until(observed, timeout=25)
            for kind, expected in zip(DEMAND, (3, 12, 6)):
                assert abs(first.get(kind, -100) - expected) <= .21, (kind, first)
                assert state["metrics"]["active"][kind] > 0, (kind, state["metrics"])
                assert any(entity["type"] == kind for entity in state["entities"]), kind
            assert state["metrics"]["issued"] == {"motorcycle": 4, "car": 1, "pedestrian": 2}, state
            checkpoint = sorted(state["entities"], key=lambda entity: entity["id"])
            send("pause")
            return first, checkpoint, until(lambda state: state["status"] == "paused")

        hello = until(lambda state: True)
        assert hello.get("scenario") in ("normal", "morning", "noon", "afternoon"), hello
        assert hello.get("simSpeed") in (1, 2, 4), hello
        try:
            first, checkpoint, paused = observe_departures("start" if hello["status"] == "idle" else "reset")
            frozen_time = paused["simTime"]
            deadline = time.monotonic() + .8
            while time.monotonic() < deadline:
                state = until(lambda state: True, timeout=2)
                assert state["status"] == "paused" and state["simTime"] == frozen_time, state

            invalid = [
                "{",
                json.dumps({"command": "set_demand", "demand": {**DEMAND, "car": 10**400}}),
                json.dumps({"command": "reset", "seed": -1, "demand": dict.fromkeys(DEMAND, 0)}),
                json.dumps({"command": "set_scenario", "scenario": "rush"}),
                json.dumps({"command": "set_speed", "simSpeed": 3}),
            ]
            for raw in invalid:
                socket.send(raw)
                deadline = time.monotonic() + 5
                while True:
                    message = receive(max(.01, deadline - time.monotonic()))
                    if message.get("type") == "error":
                        break
                    assert time.monotonic() < deadline, "Invalid command did not return an error"
                state = until(lambda state: True)
                assert state["demand"] == DEMAND and state["seed"] == 42, state
                assert state["scenario"] == "normal" and state["simSpeed"] == 1, state
                assert state["status"] == "paused" and state["simTime"] == frozen_time, state

            issued = state["metrics"]["issued"]
            send("set_demand", demand=dict.fromkeys(DEMAND, 0))
            until(lambda state: not any(state["demand"].values()))
            send("resume")
            state = until(lambda state: state["simTime"] >= frozen_time + 2)
            assert state["metrics"]["issued"] == issued, "Zero demand emitted new actors"

            send("set_speed", simSpeed=2)
            until(lambda state: state.get("simSpeed") == 2)
            send("set_speed", simSpeed=1)
            state = until(lambda state: state.get("simSpeed") == 1)

            running_run_id = state["runId"]
            assert running_run_id, state
            send("set_scenario", scenario="morning")
            morning_state = until(lambda s: s.get("scenario") == "morning")
            assert morning_state["runId"] == running_run_id, morning_state

            send("set_scenario", scenario="noon")
            noon_state = until(
                lambda s: s.get("scenario") == "noon"
                and (s.get("transition") is not None or s["simTime"] > morning_state["simTime"])
            )
            assert noon_state["runId"] == running_run_id, noon_state
            assert noon_state["scenario"] == "noon", noon_state
            if noon_state.get("transition") is not None:
                assert noon_state["transition"]["from"] == "morning", noon_state
                assert noon_state["transition"]["to"] == "noon", noon_state
                assert 0.0 <= noon_state["transition"]["progress"] <= 1.0, noon_state

            second, second_checkpoint, _ = observe_departures("reset")
            assert first == second, (first, second)
            assert checkpoint == second_checkpoint, "Same seed produced different actor positions/types"
            print("PASS: network identity, Origin, startup actors, pause, validation, zero demand, speed, smooth scenario switch, reset/seed.", flush=True)
        finally:
            send("pause")
            until(lambda state: state["status"] in ("paused", "idle", "error"))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--http-url", default="http://127.0.0.1:5173")
    parser.add_argument("--ws-url", default="ws://127.0.0.1:8765")
    options = parser.parse_args()
    check(options.http_url, options.ws_url)
