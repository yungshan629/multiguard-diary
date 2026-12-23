"""End-to-end check in the real Workers runtime, with a stub in place of Gemini.

Run:  python test/e2e.py      (needs: pip install playwright && playwright install chromium)
Uses a throwaway database in a temp folder; never touches .wrangler or production.
"""
import base64, datetime as dt, json, os, pathlib, subprocess, sys, tempfile, threading, time, urllib.request
from http.server import BaseHTTPRequestHandler, HTTPServer
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).parent.parent; OUT = pathlib.Path(os.environ.get("SHOTS", tempfile.mkdtemp())); OUT.mkdir(exist_ok=True, parents=True)
PORT, BASE, PASS = 8791, "http://localhost:8791", "test-passcode-123"
seen, mode = [], {"fail": False}
LAB = {"is_lab_report": True, "report_date": "2026-07-22", "clinic": "Test Vets", "results": [
  dict(code="CREA", name="CREA", qualifier="", value=158, unit="umol/L", ref_low=71, ref_high=212, flag="normal"),
  dict(code="BUN", name="BUN", qualifier="", value=13.9, unit="mmol/L", ref_low=5.7, ref_high=12.9, flag="high"),
  dict(code="K", name="K", qualifier="", value=41, unit="mmol/L", ref_low=3.5, ref_high=5.8, flag="normal"),
  dict(code="OTHER", name="<img src=x onerror=alert(1)>", qualifier="<", value=5, unit="?", ref_low=None, ref_high=None, flag="none")]}
class Stub(BaseHTTPRequestHandler):
    def do_POST(self):
        b = json.loads(self.rfile.read(int(self.headers["content-length"]))); seen.append(b)
        if mode["fail"]: self.send_response(500); self.end_headers(); return
        p = b["generationConfig"]["responseFormat"]["text"]["schema"]["properties"]
        o = LAB if "results" in p else dict(cat_visible=True, image_quality="good", posture="loaf", description="一隻虎斑貓趴在墊子上。", note_tags=["eating_less", "made_up"])
        r = json.dumps({"candidates": [{"content": {"parts": [{"text": json.dumps(o)}]}}]}).encode()
        self.send_response(200); self.send_header("content-length", str(len(r))); self.end_headers(); self.wfile.write(r)
    def log_message(self, *a): pass
threading.Thread(target=HTTPServer(("127.0.0.1", 8792), Stub).serve_forever, daemon=True).start()

tmp = tempfile.mkdtemp(); env = {**os.environ, "WRANGLER_SEND_METRICS": "false", "CI": "1"}
wr = ["npx", "wrangler"]
subprocess.run([*wr, "d1", "migrations", "apply", "DB", "--local", "--persist-to", tmp], cwd=ROOT, env=env, check=True, capture_output=True)
log = open(OUT / "wrangler.log", "w")
srv = subprocess.Popen([*wr, "dev", "--port", str(PORT), "--persist-to", tmp, "--test-scheduled", "--var", f"APP_PASSCODE:{PASS}", "SESSION_SECRET:" + "a" * 40, "GEMINI_API_KEY:stub", "GEMINI_BASE:http://127.0.0.1:8792"], cwd=ROOT, env=env, stdout=log, stderr=log, start_new_session=True)
def ok(c, m): print(("ok   " if c else "FAIL ") + m); ok.bad += not c
ok.bad = 0
try:
    for _ in range(60):
        try: urllib.request.urlopen(BASE + "/api/demo").read(); break
        except Exception: time.sleep(1)
    with sync_playwright() as p:
        br = p.chromium.launch(); ctx = br.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, locale="zh-TW"); pg = ctx.new_page(); errs = []
        pg.on("pageerror", lambda e: errs.append(str(e))); pg.on("console", lambda m: m.type == "error" and "status of 401" not in m.text and errs.append(m.text)); pg.on("dialog", lambda d: (errs.append("dialog"), d.dismiss()))
        shot = lambda n, full=True: pg.screenshot(path=str(OUT / f"{n}.png"), full_page=full)
        wide = lambda: pg.evaluate("document.documentElement.scrollWidth - innerWidth")
        # public demo
        pg.goto(BASE + "/"); pg.wait_for_selector("figure svg"); ok("drifting down" in pg.inner_text("main"), "demo shows the detected decline"); shot("demo-trends"); ok(wide() <= 0, "demo fits a phone")
        pg.click("nav button:nth-child(2)"); pg.wait_for_selector(".multiples svg"); shot("demo-labs"); ok(wide() <= 0, "labs fit a phone")
        pg.click("nav button:nth-child(3)"); shot("demo-method")
        # private side is closed
        api = lambda m, u, **k: ctx.request.fetch(BASE + u, method=m, headers={"origin": BASE, **k.pop("headers", {})}, **k)
        for m, u in [("GET", "/api/state"), ("GET", "/api/export"), ("PUT", "/api/logs/2026-01-01"), ("GET", "/api/files/report/x"), ("POST", "/api/reports")]: ok(api(m, u).status == 401, f"signed out: {m} {u} refused")
        pg.goto(BASE + "/app"); pg.fill("#pc", "wrong"); pg.click("form .btn"); pg.locator("#toast:not(:empty)").wait_for(); ok("不正確" in pg.inner_text("#toast"), "wrong passcode refused")
        pg.fill("#pc", PASS); pg.click("form .btn"); pg.wait_for_selector("#w"); ok(True, "sign in"); shot("app-empty")
        ok(ctx.request.fetch(BASE + "/api/settings", method="PUT", headers={"origin": "https://evil.example"}, data={"cat_name": "x"}).status == 403, "cross-site write refused")
        # food, then a day with photo
        ok(api("POST", "/api/foods", data={"name": "罐頭", "kcal100": 95}).ok and api("POST", "/api/foods", data={"name": "雞胸肉", "kcal100": 165}).ok, "foods added")
        pg.reload(); pg.wait_for_selector("#f1"); pg.fill("#w", "4.12"); pg.fill("#f1", "80"); pg.fill("#f2", "0"); pg.fill("#n", "吃得比較慢"); pg.click(".chips button:nth-child(2)")
        ok("76" in pg.inner_text("form"), "running calorie total")
        jpg = pg.evaluate("async()=>{const c=document.createElement('canvas');c.width=3000;c.height=2000;const x=c.getContext('2d');x.fillStyle='#987';x.fillRect(0,0,3000,2000);const b=await new Promise(r=>c.toBlob(r,'image/jpeg'));return btoa(String.fromCharCode(...new Uint8Array(await b.arrayBuffer())))}")
        jpg = base64.b64decode(jpg); jpg = jpg[:2] + b"\xff\xe1\x00\x10Exif\x00\x00GPSTEST!" + jpg[2:]
        pg.set_input_files("#p", {"name": "a.jpg", "mimeType": "image/jpeg", "buffer": jpg}); shot("app-log"); pg.click("form > .btn"); pg.locator("#toast", has_text="已儲存").wait_for()
        st = api("GET", "/api/state").json(); L = st["logs"][0]; ok(L["weight_kg"] == 4.12 and L["kcal"] == 76 and L["tags"] == ["food_change"], "day saved")
        ok(st["photos"][0]["observation"]["note_tags"] == ["eating_less"], "photo described, unknown tag dropped"); sent = base64.b64decode(seen[-1]["contents"][0]["parts"][1]["inlineData"]["data"]); ok(b"GPSTEST" not in sent and len(sent) > 500, "location data removed before upload"); ok(api("GET", st["photos"][0]["url"]).body() == sent, "stored photo round-trips")
        # relabelled food must not rewrite history
        api("PUT", "/api/foods/1", data={"name": "罐頭", "kcal100": 200, "active": True}); api("PUT", "/api/logs/" + L["date"], data={"weight_kg": 4.12, "meals": [{"food_id": 1, "g": 80}], "note": "吃得比較慢", "tags": []}); ok(api("GET", "/api/state").json()["logs"][0]["kcal"] == 76, "old calories stay frozen")
        # blood test: read, check, correct, confirm
        pdf = pg.context.new_page(); pdf.set_content("<h1>Blood test</h1><p>CREA 158 umol/L</p>"); data = pdf.pdf() + b"%" + os.urandom(2_500_000); pdf.close()
        pg.reload(); pg.wait_for_selector("nav"); pg.click("nav button:nth-child(3)"); pg.set_input_files("#rf", {"name": "r.pdf", "mimeType": "application/pdf", "buffer": data}); pg.wait_for_selector(".result"); shot("app-review")
        ok(seen[-1]["contents"][0]["parts"][1]["inlineData"]["mimeType"] == "application/pdf", "PDF sent for reading"); ok("小數點" in pg.inner_text("main"), "lost decimal point is flagged"); ok(not pg.query_selector("main img"), "report text cannot inject HTML")
        ok(api("GET", "/api/state").json()["reports"][0]["status"] == "draft", "nothing confirmed yet")
        k = pg.locator(".result").nth(2).locator("input").nth(1); k.fill("4.1"); pg.click("button.btn:not([type=button])"); pg.locator("#toast", has_text="已儲存").wait_for()
        r = api("GET", "/api/state").json()["reports"][0]; ok(r["status"] == "confirmed" and r["results"][2]["value_si"] == 4.1 and r["results"][3]["qualifier"] == "<", "corrected values saved")
        ok(api("GET", "/api/files/report/" + r["id"]).body() == data, "original PDF round-trips")
        ok(api("POST", "/api/reports", headers={"content-type": "application/pdf"}, data=data).json().get("duplicate") is True, "same file is not added twice")
        ok(api("POST", "/api/reports", headers={"content-type": "application/pdf"}, data=b"<html>").status == 415, "disguised file refused")
        # manual entry in old units, AI failure keeps the file and can be retried
        ok(api("PUT", "/api/reports/new", data={"report_date": "2026-02-02", "clinic": "Clinic A", "results": [dict(name="CREAT", value=2.3, unit="mg/dL"), dict(name="BUN", value=34, unit="mg/dL")]}).ok, "manual entry")
        mode["fail"] = True; x = api("POST", "/api/reports", headers={"content-type": "application/pdf"}, data=data + b"\n").json(); ok(x["error"] == "ai_failed", "AI failure reported, file kept")
        mode["fail"] = False; y = api("POST", "/api/reports", headers={"content-type": "application/pdf"}, data=data + b"\n").json(); ok(y["id"] == x["id"] and not y["error"], "same file can be retried"); api("DELETE", "/api/reports/" + x["id"])
        ok(len(api("GET", "/api/state").json()["reports"]) == 2, "report deleted"); pg.reload(); pg.wait_for_selector("nav"); pg.click("nav button:nth-child(3)"); pg.wait_for_selector(".multiples svg"); shot("app-labs")
        # sixty days with a decline, then the daily job
        t0 = dt.date.fromisoformat(st["today"])
        for i in range(60): api("PUT", f"/api/logs/{t0 - dt.timedelta(days=60 - i)}", data={"weight_kg": round(4.4 + [.03, -.04, .01, .05, -.02][i % 5] - max(0, i - 25) * .01, 2), "meals": [], "note": "", "tags": []})
        a = api("GET", "/api/state").json()["analysis"]["weight"]; ok(a["status"] == "trend_down", "decline detected from " + str(a["onset_date"]))
        urllib.request.urlopen(BASE + "/cdn-cgi/handler/scheduled").read(); ex = api("GET", "/api/export").json(); ok(len(ex["alerts"]) >= 1, "alert history kept, export works")
        api("PUT", "/api/settings", data={"cat_name": "測試貓", "ref_weight": "4.4"}); pg.reload(); pg.wait_for_selector("nav"); pg.click("nav button:nth-child(2)"); pg.wait_for_selector("figure svg"); shot("app-trends"); ok("給獸醫的摘要" in pg.inner_text("main"), "vet summary shown"); pg.click("nav button:nth-child(4)"); shot("app-settings"); ok(wide() <= 0, "settings fit a phone")
        pg.set_viewport_size({"width": 1200, "height": 900}); pg.emulate_media(color_scheme="dark"); pg.goto(BASE + "/demo"); pg.wait_for_selector("figure svg"); f = pg.locator("figure svg").first.bounding_box(); pg.mouse.move(f["x"] + f["width"] * .7, f["y"] + 100); shot("demo-desktop-dark", False)
        pg.goto(BASE + "/app"); pg.wait_for_selector("nav"); pg.click(".top .link:last-child"); pg.wait_for_selector("#pc"); ok(api("GET", "/api/state").status == 401, "sign out")
        codes = [api("POST", "/api/login", data={"passcode": "no"}).status for _ in range(9)]; ok(codes[-1] == 429, "repeated guesses are blocked")
        ok(not errs, "no browser errors " + str(errs[:3])); br.close()
finally:
    import signal; os.killpg(srv.pid, signal.SIGTERM)
print("failures:", ok.bad); sys.exit(bool(ok.bad))
