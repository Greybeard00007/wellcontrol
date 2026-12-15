"""Fingerprint the simulator: fly every scenario through one fixed control script.

A tool for refactoring the engine, not a test. Run it before and after a change
that should alter nothing, and compare:

    python scripts/sim_fingerprint.py before.json
    ... refactor ...
    python scripts/sim_fingerprint.py after.json
    cmp before.json after.json

Identical files mean every scenario produced the same floats, events and trace,
bit for bit. It is deliberately not a pinned test: a physics fix is supposed to
change these hashes.
"""
import hashlib, json, sys, dataclasses
from wellcontrol.sim.session import Session
from wellcontrol.sim.scenario import SCENARIOS

def digest(obj):
    return hashlib.sha256(repr(obj).encode()).hexdigest()[:16]

out = {}
for sc in SCENARIOS:
    s = Session.for_scenario(sc.key)
    sim = s.simulator
    script = [(0, None, None), (120, 30.0, 35.0), (600, 30.0, 20.0), (300, 0.0, 10.0), (200, 20.0, 50.0)]
    for seconds, spm, choke in script:
        if spm is not None:
            if spm <= 0: sim.pump.stop()
            else: sim.pump.command(spm)
        if choke is not None:
            sim.choke.command(choke)
        for _ in range(int(seconds / 0.2)):
            sim.step(0.2)
    st = sim.state
    fields = {f.name: getattr(st, f.name) for f in dataclasses.fields(st) if f.name not in ("event_log", "trace")}
    events = [(e.kind.value, round(e.time_s, 6), e.message) for e in st.event_log.events]
    trace = [repr(t) for t in st.trace]
    out[sc.key] = {"state": digest(sorted(fields.items(), key=lambda kv: kv[0])), "events": digest(events),
                   "trace": digest(trace), "gas_pv": repr(sim._gas_pv), "time": st.time_s}
json.dump(out, open(sys.argv[1], "w"), indent=1)
print(len(out), "scenarios fingerprinted")
